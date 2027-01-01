import type {
  ClassSectionTimetableView,
  DayOfWeek,
  GeneratedTimetableRecord,
  SchoolClass,
  SchoolSettings,
  Section,
  Subject,
  Teacher,
  TeacherTimetableView,
  TeachingAssignment,
  TimetableOptimizationMetrics,
  TimetableSlot,
  TimetableSolveRequest,
  TimetableSolveResponse,
  TimetableValidateResponse,
  TimetableValidationIssue,
  TimetableVerificationReport,
} from '../src/types/index.ts';

interface ResolvedSection {
  key: string;
  classId: string;
  className: string;
  section: Section;
}

interface IndexedAssignment {
  index: number;
  id: string;
  classId: string;
  className: string;
  sectionId: string;
  sectionName: string;
  sectionKey: string;
  sectionIndex: number;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  requiresLab: boolean;
  teacherId: string;
  teacherName: string;
  teacherIndex: number;
  roomNumber: string;
  requiredPeriods: number;
  legalSlots: number[];
}

interface SolverContext {
  days: DayOfWeek[];
  numDays: number;
  periodsPerDay: number;
  numSlots: number;
  maxConsecutive: number;
  sections: ResolvedSection[];
  teachers: Teacher[];
  assignments: IndexedAssignment[];
  teacherAvailableMask: Uint8Array[]; // [tIdx][slotIdx] = 1 if available
  teacherAvailableDaysCount: number[];
}

interface PlacementState {
  teacherBusy: Uint8Array; // [tIdx * numSlots + slot]
  sectionBusy: Uint8Array; // [secIdx * numSlots + slot]
  sectionDayCount: Int16Array; // [secIdx * numDays + day]
  teacherDayCount: Int16Array; // [tIdx * numDays + day]
  asgDayCount: Int16Array; // [asgIdx * numDays + day]
  asgSlots: number[][]; // assigned slot indices per assignment
  sectionSlotAsg: Int32Array; // [secIdx * numSlots + slot] -> asgIdx or -1
  teacherSlotAsg: Int32Array; // [tIdx * numSlots + slot] -> asgIdx or -1
}

function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildSectionKey(classId: string, sectionId: string): string {
  return `${classId}::${sectionId}`;
}

function isTeacherAvailable(
  teacher: Teacher,
  day: DayOfWeek,
  period: number
): boolean {
  if (teacher.unavailableDays.includes(day)) {
    return false;
  }
  const override = teacher.availabilityOverrides.find(
    (item) => item.day === day && item.period === period
  );
  if (override && override.status === 'unavailable') {
    return false;
  }
  return true;
}

function buildAllSections(classes: SchoolClass[]): ResolvedSection[] {
  const result: ResolvedSection[] = [];
  for (const cls of classes) {
    for (const section of cls.sections) {
      result.push({
        key: buildSectionKey(cls.id, section.id),
        classId: cls.id,
        className: cls.name,
        section,
      });
    }
  }
  return result;
}

/**
 * Validates input data and checks hard-constraint feasibility before solving.
 */
export function validateTimetableRequest(
  request: TimetableSolveRequest
): TimetableValidateResponse {
  const errors: TimetableValidationIssue[] = [];
  const warnings: TimetableValidationIssue[] = [];

  const settings = request.settings;
  const workingDays = Array.isArray(settings?.workingDays) ? settings.workingDays : [];
  const periodsPerDay = Number(settings?.periodsPerDay ?? 0);
  const weeklySlotsPerSection = workingDays.length * periodsPerDay;

  if (workingDays.length === 0) {
    errors.push({
      id: 'val-no-days',
      severity: 'error',
      category: 'Schedule Structure',
      title: 'No working days configured',
      detail: 'Select at least one working day before generating a timetable.',
      targetSection: 'settings',
    });
  }

  if (!Number.isInteger(periodsPerDay) || periodsPerDay < 1 || periodsPerDay > 16) {
    errors.push({
      id: 'val-invalid-periods',
      severity: 'error',
      category: 'Schedule Structure',
      title: 'Invalid periods per day',
      detail: 'Periods per day must be a whole number between 1 and 16.',
      targetSection: 'settings',
    });
  }

  const allSections = buildAllSections(request.classes);
  const sectionByKey = new Map(allSections.map((s) => [s.key, s]));
  const teacherById = new Map(request.teachers.map((t) => [t.id, t]));
  const subjectById = new Map(request.subjects.map((s) => [s.id, s]));

  if (allSections.length === 0) {
    errors.push({
      id: 'val-no-sections',
      severity: 'error',
      category: 'Classes & Sections',
      title: 'No classes or sections found',
      detail: 'Create at least one class with a section before generating timetables.',
      targetSection: 'classes',
    });
  }

  const requestedKeys =
    Array.isArray(request.selectedSectionKeys) && request.selectedSectionKeys.length > 0
      ? request.selectedSectionKeys.filter((k) => sectionByKey.has(k))
      : request.selectedSectionKeys && request.selectedSectionKeys.length === 0
        ? []
        : allSections.map((s) => s.key);

  if (requestedKeys.length === 0 && allSections.length > 0) {
    errors.push({
      id: 'val-no-selected-sections',
      severity: 'error',
      category: 'Generation Scope',
      title: 'No class sections selected',
      detail: 'Select at least one class section in the Generation Scope panel.',
      targetSection: 'timetable',
    });
  }

  const selectedKeySet = new Set(requestedKeys);
  const scopedAssignments = request.assignments.filter((a) =>
    selectedKeySet.has(buildSectionKey(a.classId, a.sectionId))
  );

  if (requestedKeys.length > 0 && scopedAssignments.length === 0) {
    errors.push({
      id: 'val-no-assignments',
      severity: 'error',
      category: 'Missing Assignments',
      title: 'No teaching assignments for selected sections',
      detail: 'Add teaching assignments linking subjects and eligible teachers before generating.',
      targetSection: 'assignments',
    });
  }

  // Check per-section assignment presence and weekly capacity
  const sectionPeriodTotals = new Map<string, number>();
  const sectionAssignmentCounts = new Map<string, number>();
  for (const key of requestedKeys) {
    sectionPeriodTotals.set(key, 0);
    sectionAssignmentCounts.set(key, 0);
  }

  const teacherPeriodTotals = new Map<string, number>();
  const teacherAssignmentLists = new Map<string, TeachingAssignment[]>();
  const involvedTeacherIds = new Set<string>();

  for (const asg of scopedAssignments) {
    const secKey = buildSectionKey(asg.classId, asg.sectionId);
    const resolvedSec = sectionByKey.get(secKey);
    const teacher = teacherById.get(asg.teacherId);
    const subject = subjectById.get(asg.subjectId);

    if (!resolvedSec) {
      errors.push({
        id: `val-missing-sec-${asg.id}`,
        severity: 'error',
        category: 'Missing Reference',
        title: 'Assignment references unknown class section',
        detail: `Assignment ${asg.id} points to a class or section that no longer exists.`,
        targetSection: 'assignments',
      });
      continue;
    }

    const secLabel = `${resolvedSec.className} – Section ${resolvedSec.section.name}`;

    if (!subject) {
      errors.push({
        id: `val-missing-sub-${asg.id}`,
        severity: 'error',
        category: 'Missing Subject',
        title: `${secLabel} references an unknown subject`,
        detail: `Remove or reassign the missing subject record in Teaching Assignments.`,
        targetSection: 'assignments',
      });
      continue;
    }

    if (subject.status !== 'active') {
      errors.push({
        id: `val-inactive-sub-${asg.id}`,
        severity: 'error',
        category: 'Inactive Subject',
        title: `${subject.name} (${subject.code}) is inactive`,
        detail: `${secLabel} requires ${subject.name}, which is currently marked inactive.`,
        targetSection: 'subjects',
      });
    }

    if (!teacher) {
      errors.push({
        id: `val-missing-tch-${asg.id}`,
        severity: 'error',
        category: 'Missing Teacher',
        title: `${secLabel} · ${subject.name} has no teacher`,
        detail: `Assign an eligible active teacher to this subject before generating.`,
        targetSection: 'assignments',
      });
      continue;
    }

    involvedTeacherIds.add(teacher.id);

    if (teacher.status !== 'active') {
      errors.push({
        id: `val-inactive-tch-${asg.id}`,
        severity: 'error',
        category: 'Inactive Teacher',
        title: `${teacher.name} is inactive`,
        detail: `${teacher.name} is assigned to ${secLabel} (${subject.name}) but marked inactive.`,
        targetSection: 'teachers',
      });
    }

    if (!teacher.eligibleSubjectIds.includes(subject.id)) {
      errors.push({
        id: `val-inelig-sub-${asg.id}`,
        severity: 'error',
        category: 'Eligibility Constraint',
        title: `${teacher.name} is not eligible for ${subject.name}`,
        detail: `${secLabel} assigns ${subject.name} to ${teacher.name}, who is not qualified for this subject.`,
        targetSection: 'teachers',
      });
    }

    if (
      teacher.eligibleClassIds.length > 0 &&
      !teacher.eligibleClassIds.includes(asg.classId)
    ) {
      errors.push({
        id: `val-inelig-cls-${asg.id}`,
        severity: 'error',
        category: 'Eligibility Constraint',
        title: `${teacher.name} is not eligible for ${resolvedSec.className}`,
        detail: `${secLabel} assigns ${subject.name} to ${teacher.name}, who is not marked eligible for ${resolvedSec.className}.`,
        targetSection: 'teachers',
      });
    } else if (teacher.eligibleClassIds.length === 0) {
      errors.push({
        id: `val-nocls-elig-${asg.id}`,
        severity: 'error',
        category: 'Eligibility Constraint',
        title: `${teacher.name} has no eligible classes set`,
        detail: `Assign eligible classes for ${teacher.name} in Teacher Management before generating.`,
        targetSection: 'teachers',
      });
    }

    if (
      !Number.isInteger(asg.requiredWeeklyPeriods) ||
      asg.requiredWeeklyPeriods < 1
    ) {
      errors.push({
        id: `val-bad-req-${asg.id}`,
        severity: 'error',
        category: 'Weekly Periods',
        title: `Invalid weekly period count for ${secLabel} · ${subject.name}`,
        detail: `Required weekly periods must be at least 1 (found ${asg.requiredWeeklyPeriods}).`,
        targetSection: 'assignments',
      });
      continue;
    }

    sectionPeriodTotals.set(
      secKey,
      (sectionPeriodTotals.get(secKey) ?? 0) + asg.requiredWeeklyPeriods
    );
    sectionAssignmentCounts.set(secKey, (sectionAssignmentCounts.get(secKey) ?? 0) + 1);

    teacherPeriodTotals.set(
      teacher.id,
      (teacherPeriodTotals.get(teacher.id) ?? 0) + asg.requiredWeeklyPeriods
    );
    const list = teacherAssignmentLists.get(teacher.id) ?? [];
    list.push(asg);
    teacherAssignmentLists.set(teacher.id, list);
  }

  // Per-section capacity & missing assignment warnings
  for (const key of requestedKeys) {
    const resolvedSec = sectionByKey.get(key)!;
    const secLabel = `${resolvedSec.className} – Section ${resolvedSec.section.name}`;
    const totalReq = sectionPeriodTotals.get(key) ?? 0;
    const count = sectionAssignmentCounts.get(key) ?? 0;

    if (count === 0) {
      warnings.push({
        id: `warn-empty-sec-${key}`,
        severity: 'warning',
        category: 'Missing Assignments',
        title: `${secLabel} has no teaching assignments`,
        detail: `This section's timetable will be blank until subjects are mapped to it.`,
        targetSection: 'assignments',
      });
    } else if (weeklySlotsPerSection > 0 && totalReq > weeklySlotsPerSection) {
      errors.push({
        id: `val-sec-cap-${key}`,
        severity: 'error',
        category: 'Section Capacity',
        title: `${secLabel} exceeds weekly slot capacity`,
        detail: `Requires ${totalReq} periods/week, but only ${weeklySlotsPerSection} slot(s) exist (${workingDays.length} days × ${periodsPerDay} periods).`,
        targetSection: 'assignments',
      });
    }
  }

  // Per-teacher workload cap & availability checks
  for (const teacherId of involvedTeacherIds) {
    const teacher = teacherById.get(teacherId);
    if (!teacher) continue;

    const requiredTotal = teacherPeriodTotals.get(teacherId) ?? 0;
    if (requiredTotal > teacher.maxWeeklyPeriods) {
      errors.push({
        id: `val-tch-cap-${teacher.id}`,
        severity: 'error',
        category: 'Teacher Workload Limit',
        title: `${teacher.name} exceeds maximum weekly periods`,
        detail: `Assigned ${requiredTotal} periods/week across selected sections, exceeding their limit of ${teacher.maxWeeklyPeriods}.`,
        targetSection: 'teachers',
      });
    }

    if (weeklySlotsPerSection > 0) {
      let openSlots = 0;
      for (const day of workingDays) {
        for (let p = 1; p <= periodsPerDay; p++) {
          if (isTeacherAvailable(teacher, day, p)) {
            openSlots++;
          }
        }
      }

      if (requiredTotal > openSlots) {
        errors.push({
          id: `val-tch-avail-${teacher.id}`,
          severity: 'error',
          category: 'Teacher Availability',
          title: `${teacher.name} lacks enough available periods`,
          detail: `Needs ${requiredTotal} periods/week, but only ${openSlots} slot(s) are available after applying unavailable days and period overrides.`,
          targetSection: 'teachers',
        });
      }

      // Check per-assignment feasibility against teacher open slots
      const assignedList = teacherAssignmentLists.get(teacherId) ?? [];
      const uniqueSections = new Set(
        assignedList.map((a) => buildSectionKey(a.classId, a.sectionId))
      );
      if (uniqueSections.size === 1 && openSlots < requiredTotal) {
        // already covered above
      }
      if (requiredTotal > 0 && openSlots > 0 && requiredTotal === openSlots) {
        warnings.push({
          id: `warn-tch-tight-${teacher.id}`,
          severity: 'warning',
          category: 'Tight Availability',
          title: `${teacher.name} has zero spare available slots`,
          detail: `All ${openSlots} available slots for ${teacher.name} must be used to meet required periods.`,
          targetSection: 'teachers',
        });
      }
    }
  }

  const totalRequiredPeriods = scopedAssignments.reduce(
    (sum, a) => sum + (Number.isInteger(a.requiredWeeklyPeriods) && a.requiredWeeklyPeriods > 0 ? a.requiredWeeklyPeriods : 0),
    0
  );

  return {
    feasible: errors.length === 0,
    errors,
    warnings,
    summary: {
      selectedSections: requestedKeys.length,
      selectedAssignments: scopedAssignments.length,
      totalRequiredPeriods,
      weeklySlotsPerSection,
      activeTeachersInvolved: involvedTeacherIds.size,
    },
  };
}

function buildSolverContext(request: TimetableSolveRequest): SolverContext {
  const days = request.settings.workingDays;
  const numDays = days.length;
  const periodsPerDay = request.settings.periodsPerDay;
  const numSlots = numDays * periodsPerDay;
  const maxConsecutive = Math.max(1, request.settings.maxConsecutivePeriodsPerTeacher || 3);

  const allSections = buildAllSections(request.classes);
  const selectedKeys =
    Array.isArray(request.selectedSectionKeys) && request.selectedSectionKeys.length > 0
      ? new Set(request.selectedSectionKeys)
      : new Set(allSections.map((s) => s.key));

  const sections = allSections.filter((s) => selectedKeys.has(s.key));
  const sectionIdxByKey = new Map(sections.map((s, idx) => [s.key, idx]));

  const teacherIdxById = new Map(request.teachers.map((t, idx) => [t.id, idx]));
  const subjectById = new Map(request.subjects.map((s) => [s.id, s]));

  const teacherAvailableMask: Uint8Array[] = [];
  const teacherAvailableDaysCount: number[] = [];

  for (const teacher of request.teachers) {
    const mask = new Uint8Array(numSlots);
    let availDays = 0;
    for (let d = 0; d < numDays; d++) {
      let dayHasSlot = false;
      for (let p = 0; p < periodsPerDay; p++) {
        if (isTeacherAvailable(teacher, days[d], p + 1)) {
          mask[d * periodsPerDay + p] = 1;
          dayHasSlot = true;
        }
      }
      if (dayHasSlot) availDays++;
    }
    teacherAvailableMask.push(mask);
    teacherAvailableDaysCount.push(Math.max(1, availDays));
  }

  const scopedAssignments = request.assignments.filter((a) =>
    sectionIdxByKey.has(buildSectionKey(a.classId, a.sectionId))
  );

  const assignments: IndexedAssignment[] = scopedAssignments.map((asg, index) => {
    const sectionKey = buildSectionKey(asg.classId, asg.sectionId);
    const sectionIndex = sectionIdxByKey.get(sectionKey)!;
    const secInfo = sections[sectionIndex];
    const teacherIndex = teacherIdxById.get(asg.teacherId)!;
    const teacher = request.teachers[teacherIndex];
    const subject = subjectById.get(asg.subjectId)!;

    const legalSlots: number[] = [];
    const mask = teacherAvailableMask[teacherIndex];
    for (let slot = 0; slot < numSlots; slot++) {
      if (mask[slot] === 1) {
        legalSlots.push(slot);
      }
    }

    return {
      index,
      id: asg.id,
      classId: asg.classId,
      className: secInfo.className,
      sectionId: asg.sectionId,
      sectionName: secInfo.section.name,
      sectionKey,
      sectionIndex,
      subjectId: asg.subjectId,
      subjectName: subject.name,
      subjectCode: subject.code,
      requiresLab: subject.requiresLab,
      teacherId: asg.teacherId,
      teacherName: teacher.name,
      teacherIndex,
      roomNumber: secInfo.section.roomNumber,
      requiredPeriods: asg.requiredWeeklyPeriods,
      legalSlots,
    };
  });

  return {
    days,
    numDays,
    periodsPerDay,
    numSlots,
    maxConsecutive,
    sections,
    teachers: request.teachers,
    assignments,
    teacherAvailableMask,
    teacherAvailableDaysCount,
  };
}

function createEmptyState(ctx: SolverContext): PlacementState {
  const numT = ctx.teachers.length;
  const numS = ctx.sections.length;
  const sectionSlotAsg = new Int32Array(numS * ctx.numSlots);
  sectionSlotAsg.fill(-1);
  const teacherSlotAsg = new Int32Array(numT * ctx.numSlots);
  teacherSlotAsg.fill(-1);

  return {
    teacherBusy: new Uint8Array(numT * ctx.numSlots),
    sectionBusy: new Uint8Array(numS * ctx.numSlots),
    sectionDayCount: new Int16Array(numS * ctx.numDays),
    teacherDayCount: new Int16Array(numT * ctx.numDays),
    asgDayCount: new Int16Array(ctx.assignments.length * ctx.numDays),
    asgSlots: ctx.assignments.map(() => []),
    sectionSlotAsg,
    teacherSlotAsg,
  };
}

function placeLesson(
  ctx: SolverContext,
  st: PlacementState,
  asg: IndexedAssignment,
  slot: number
): void {
  const day = Math.floor(slot / ctx.periodsPerDay);
  st.teacherBusy[asg.teacherIndex * ctx.numSlots + slot] = 1;
  st.sectionBusy[asg.sectionIndex * ctx.numSlots + slot] = 1;
  st.sectionDayCount[asg.sectionIndex * ctx.numDays + day] += 1;
  st.teacherDayCount[asg.teacherIndex * ctx.numDays + day] += 1;
  st.asgDayCount[asg.index * ctx.numDays + day] += 1;
  st.sectionSlotAsg[asg.sectionIndex * ctx.numSlots + slot] = asg.index;
  st.teacherSlotAsg[asg.teacherIndex * ctx.numSlots + slot] = asg.index;
  st.asgSlots[asg.index].push(slot);
}

function unplaceLesson(
  ctx: SolverContext,
  st: PlacementState,
  asg: IndexedAssignment,
  slot: number
): void {
  const day = Math.floor(slot / ctx.periodsPerDay);
  st.teacherBusy[asg.teacherIndex * ctx.numSlots + slot] = 0;
  st.sectionBusy[asg.sectionIndex * ctx.numSlots + slot] = 0;
  st.sectionDayCount[asg.sectionIndex * ctx.numDays + day] -= 1;
  st.teacherDayCount[asg.teacherIndex * ctx.numDays + day] -= 1;
  st.asgDayCount[asg.index * ctx.numDays + day] -= 1;
  st.sectionSlotAsg[asg.sectionIndex * ctx.numSlots + slot] = -1;
  st.teacherSlotAsg[asg.teacherIndex * ctx.numSlots + slot] = -1;
  const arr = st.asgSlots[asg.index];
  const idx = arr.lastIndexOf(slot);
  if (idx !== -1) arr.splice(idx, 1);
}

function countFreeSlotsForAssignment(
  ctx: SolverContext,
  st: PlacementState,
  asg: IndexedAssignment
): number {
  const tBase = asg.teacherIndex * ctx.numSlots;
  const sBase = asg.sectionIndex * ctx.numSlots;
  let count = 0;
  for (let i = 0; i < asg.legalSlots.length; i++) {
    const slot = asg.legalSlots[i];
    if (st.teacherBusy[tBase + slot] === 0 && st.sectionBusy[sBase + slot] === 0) {
      count++;
    }
  }
  return count;
}

/**
 * Scores a candidate slot (lower is better) for soft optimization during construction.
 */
function scoreCandidateSlot(
  ctx: SolverContext,
  st: PlacementState,
  asg: IndexedAssignment,
  slot: number,
  noise: number
): number {
  const day = Math.floor(slot / ctx.periodsPerDay);
  const period = slot % ctx.periodsPerDay;

  let score = noise;

  // 1. Subject spread across days (strongly avoid stacking same subject in one day)
  const currentSameDay = st.asgDayCount[asg.index * ctx.numDays + day];
  const maxIdealPerDay = Math.ceil(asg.requiredPeriods / ctx.numDays);
  const minIdealPerDay = Math.floor(asg.requiredPeriods / ctx.numDays);

  if (currentSameDay >= maxIdealPerDay) {
    score += 140;
  } else if (currentSameDay >= Math.max(1, minIdealPerDay)) {
    score += 35;
  }

  // 2. Balance teacher daily workload across available days
  const tDayLoad = st.teacherDayCount[asg.teacherIndex * ctx.numDays + day];
  score += tDayLoad * 10;

  // 3. Balance section daily workload across working days
  const sDayLoad = st.sectionDayCount[asg.sectionIndex * ctx.numDays + day];
  score += sDayLoad * 6;

  // 4. Consecutive teaching streak check for the teacher on that day
  const tBase = asg.teacherIndex * ctx.numSlots + day * ctx.periodsPerDay;
  let left = 0;
  for (let p = period - 1; p >= 0 && st.teacherBusy[tBase + p] === 1; p--) {
    left++;
  }
  let right = 0;
  for (
    let p = period + 1;
    p < ctx.periodsPerDay && st.teacherBusy[tBase + p] === 1;
    p++
  ) {
    right++;
  }
  const streak = left + 1 + right;
  if (streak > ctx.maxConsecutive) {
    score += 80 * (streak - ctx.maxConsecutive);
  } else if (streak >= 3) {
    score += 8;
  }

  // 5. Avoid introducing isolated idle gaps in teacher's day
  if (tDayLoad > 0 && left === 0 && right === 0) {
    let hasEarlier = false;
    let hasLater = false;
    for (let p = 0; p < period; p++) {
      if (st.teacherBusy[tBase + p] === 1) {
        hasEarlier = true;
        break;
      }
    }
    for (let p = period + 1; p < ctx.periodsPerDay; p++) {
      if (st.teacherBusy[tBase + p] === 1) {
        hasLater = true;
        break;
      }
    }
    if (!hasEarlier && !hasLater) {
      // Wait: if day has load > 0 and neither earlier nor later found, shouldn't happen
    } else if (hasEarlier && hasLater) {
      // Fills an existing gap! Big bonus.
      score -= 18;
    } else {
      // Creates distance from existing block
      let nearestDist = ctx.periodsPerDay;
      for (let p = 0; p < ctx.periodsPerDay; p++) {
        if (st.teacherBusy[tBase + p] === 1) {
          const dist = Math.abs(p - period);
          if (dist < nearestDist) nearestDist = dist;
        }
      }
      if (nearestDist >= 2) {
        score += (nearestDist - 1) * 14;
      }
    }
  }

  // 6. Gentle preference for earlier/midday periods so afternoons stay balanced
  score += period * 0.4;

  return score;
}

/**
 * Evaluates full soft-constraint penalty of a complete valid schedule (lower is better).
 */
function evaluateGlobalPenalty(ctx: SolverContext, st: PlacementState): {
  totalPenalty: number;
  maxConsecutiveObserved: number;
  consecutiveLimitExceedances: number;
  totalTeacherIdleGaps: number;
  subjectSpreadScore: number;
  dailyBalanceScore: number;
} {
  let penalty = 0;
  let spreadViolations = 0;
  let spreadMaxPossible = 0;

  // Subject day spread penalty
  for (let a = 0; a < ctx.assignments.length; a++) {
    const asg = ctx.assignments[a];
    const idealMax = Math.ceil(asg.requiredPeriods / ctx.numDays);
    const idealMin = Math.floor(asg.requiredPeriods / ctx.numDays);
    spreadMaxPossible += Math.max(1, asg.requiredPeriods);
    for (let d = 0; d < ctx.numDays; d++) {
      const cnt = st.asgDayCount[a * ctx.numDays + d];
      if (cnt > idealMax) {
        const excess = cnt - idealMax;
        penalty += excess * 120;
        spreadViolations += excess;
      } else if (cnt === 0 && asg.requiredPeriods >= ctx.numDays) {
        penalty += 45;
      } else if (cnt > Math.max(1, idealMin) && asg.requiredPeriods <= ctx.numDays) {
        penalty += 25;
        spreadViolations += 0.5;
      }
    }
  }

  // Teacher consecutive streak, idle gaps, and daily balance
  let maxConsecutiveObserved = 0;
  let consecutiveLimitExceedances = 0;
  let totalTeacherIdleGaps = 0;
  let balanceDeviationSum = 0;
  let totalTeacherLessons = 0;

  for (let t = 0; t < ctx.teachers.length; t++) {
    const tTotal = ctx.assignments
      .filter((a) => a.teacherIndex === t)
      .reduce((sum, a) => sum + a.requiredPeriods, 0);
    if (tTotal === 0) continue;

    totalTeacherLessons += tTotal;
    const availDays = ctx.teacherAvailableDaysCount[t];
    const targetPerDay = tTotal / availDays;

    for (let d = 0; d < ctx.numDays; d++) {
      const dayLoad = st.teacherDayCount[t * ctx.numDays + d];
      if (dayLoad > 0) {
        const diff = dayLoad - targetPerDay;
        penalty += diff * diff * 6;
        balanceDeviationSum += Math.abs(diff);
      } else if (targetPerDay >= 1) {
        // Check if teacher actually has availability on this day
        const tMask = ctx.teacherAvailableMask[t];
        let hasAvail = false;
        for (let p = 0; p < ctx.periodsPerDay; p++) {
          if (tMask[d * ctx.periodsPerDay + p] === 1) {
            hasAvail = true;
            break;
          }
        }
        if (hasAvail) {
          penalty += targetPerDay * targetPerDay * 4;
          balanceDeviationSum += targetPerDay;
        }
      }

      const tBase = t * ctx.numSlots + d * ctx.periodsPerDay;
      let firstP = -1;
      let lastP = -1;
      let run = 0;
      for (let p = 0; p < ctx.periodsPerDay; p++) {
        if (st.teacherBusy[tBase + p] === 1) {
          if (firstP === -1) firstP = p;
          lastP = p;
          run++;
          if (run > maxConsecutiveObserved) maxConsecutiveObserved = run;
          if (run > ctx.maxConsecutive) {
            consecutiveLimitExceedances++;
            penalty += 60;
          } else if (run >= 3) {
            penalty += 4;
          }
        } else {
          run = 0;
        }
      }

      if (firstP !== -1 && lastP > firstP) {
        const span = lastP - firstP + 1;
        const gaps = span - dayLoad;
        if (gaps > 0) {
          totalTeacherIdleGaps += gaps;
          penalty += gaps * 12;
        }
      }
    }
  }

  // Section daily balance & gentle period-position tie-breaker
  for (let s = 0; s < ctx.sections.length; s++) {
    const sTotal = ctx.assignments
      .filter((a) => a.sectionIndex === s)
      .reduce((sum, a) => sum + a.requiredPeriods, 0);
    if (sTotal === 0) continue;
    const target = sTotal / ctx.numDays;
    for (let d = 0; d < ctx.numDays; d++) {
      const cnt = st.sectionDayCount[s * ctx.numDays + d];
      const diff = cnt - target;
      penalty += diff * diff * 4;
    }
  }

  const subjectSpreadScore = Math.max(
    0,
    Math.min(100, Math.round((1 - spreadViolations / Math.max(1, spreadMaxPossible)) * 100))
  );
  const dailyBalanceScore = Math.max(
    0,
    Math.min(
      100,
      Math.round((1 - balanceDeviationSum / Math.max(1, totalTeacherLessons * 1.25)) * 100)
    )
  );

  return {
    totalPenalty: Math.round(penalty * 10) / 10,
    maxConsecutiveObserved,
    consecutiveLimitExceedances,
    totalTeacherIdleGaps,
    subjectSpreadScore,
    dailyBalanceScore,
  };
}

/**
 * Constructive CSP backtracking solver with MRV, forward checking,
 * symmetry breaking, and randomized restarts.
 */
function constructValidTimetable(
  ctx: SolverContext,
  deadlineMs: number
): { state: PlacementState; restartsUsed: number } | null {
  const numAssignments = ctx.assignments.length;
  const teacherTotalLoad = new Int16Array(ctx.teachers.length);
  for (const asg of ctx.assignments) {
    teacherTotalLoad[asg.teacherIndex] += asg.requiredPeriods;
  }

  // Build ordered assignment list: most constrained first (slack, required periods, teacher load)
  const maxRestarts = 14;
  const nodesPerRestart = 25000;

  for (let restart = 0; restart < maxRestarts; restart++) {
    if (Date.now() > deadlineMs) break;

    const rand = createSeededRandom(20261231 + restart * 7919);
    const st = createEmptyState(ctx);
    let nodes = 0;

    // Expand task ordering for this restart
    const asgOrder = ctx.assignments
      .map((a) => ({
        index: a.index,
        slack: a.legalSlots.length - a.requiredPeriods,
        req: a.requiredPeriods,
        tLoad: teacherTotalLoad[a.teacherIndex],
        tie: restart === 0 ? a.index * 0.001 : rand(),
      }))
      .sort((a, b) => {
        // Put tighter assignments first; add slight shuffle on restarts
        if (restart < 4) {
          return (
            a.slack - b.slack ||
            b.req - a.req ||
            b.tLoad - a.tLoad ||
            a.tie - b.tie
          );
        }
        return (
          (a.slack + (rand() - 0.5) * 4) - (b.slack + (rand() - 0.5) * 4) ||
          b.tLoad - a.tLoad
        );
      })
      .map((item) => item.index);

    const remainingByAsg = new Int16Array(numAssignments);
    for (let i = 0; i < numAssignments; i++) {
      remainingByAsg[i] = ctx.assignments[i].requiredPeriods;
    }

    const totalTasks = ctx.assignments.reduce((sum, a) => sum + a.requiredPeriods, 0);

    const selectNextAssignment = (): number => {
      let bestIdx = -1;
      let bestKey = Infinity;
      for (let i = 0; i < asgOrder.length; i++) {
        const aIdx = asgOrder[i];
        const rem = remainingByAsg[aIdx];
        if (rem <= 0) continue;

        const asg = ctx.assignments[aIdx];
        const free = countFreeSlotsForAssignment(ctx, st, asg);
        if (free < rem) {
          return -2; // Immediate forward-check dead end!
        }

        const slack = free - rem;
        // MRV: fewest remaining slack slots wins, break ties by initial order
        const key = slack * 1000 - rem * 10 + i * 0.01;
        if (key < bestKey) {
          bestKey = key;
          bestIdx = aIdx;
        }
      }
      return bestIdx;
    };

    const backtrack = (placedCount: number): boolean => {
      if (placedCount === totalTasks) return true;
      if (nodes >= nodesPerRestart || Date.now() > deadlineMs) return false;
      nodes++;

      const nextAsgIdx = selectNextAssignment();
      if (nextAsgIdx === -2) return false; // Forward check failure
      if (nextAsgIdx === -1) return true;

      const asg = ctx.assignments[nextAsgIdx];
      const tBase = asg.teacherIndex * ctx.numSlots;
      const sBase = asg.sectionIndex * ctx.numSlots;

      // Collect all currently legal free slots and rank them by soft-constraint score.
      // Note: Do not prune slots by previous slot index because candidates are ordered
      // by heuristic quality rather than ascending slot index.
      const candidates: Array<{ slot: number; score: number }> = [];
      for (let i = 0; i < asg.legalSlots.length; i++) {
        const slot = asg.legalSlots[i];
        if (st.teacherBusy[tBase + slot] === 0 && st.sectionBusy[sBase + slot] === 0) {
          const noise = restart === 0 ? 0 : rand() * (restart < 5 ? 6 : 25);
          candidates.push({
            slot,
            score: scoreCandidateSlot(ctx, st, asg, slot, noise),
          });
        }
      }

      if (candidates.length < remainingByAsg[nextAsgIdx]) {
        return false;
      }

      candidates.sort((a, b) => a.score - b.score);

      for (let i = 0; i < candidates.length; i++) {
        const slot = candidates[i].slot;
        placeLesson(ctx, st, asg, slot);
        remainingByAsg[nextAsgIdx] -= 1;

        if (backtrack(placedCount + 1)) {
          return true;
        }

        remainingByAsg[nextAsgIdx] += 1;
        unplaceLesson(ctx, st, asg, slot);

        if (nodes >= nodesPerRestart || Date.now() > deadlineMs) return false;
      }

      return false;
    };

    if (backtrack(0)) {
      return { state: st, restartsUsed: restart };
    }
  }

  return null;
}

/**
 * Improves soft-constraint quality via deterministic hill-climbing moves
 * while strictly preserving every hard constraint.
 */
function optimizeTimetable(
  ctx: SolverContext,
  st: PlacementState,
  deadlineMs: number
): { beforePenalty: number; afterPenalty: number; acceptedMoves: number } {
  const initialEval = evaluateGlobalPenalty(ctx, st);
  let currentPenalty = initialEval.totalPenalty;
  let acceptedMoves = 0;

  if (ctx.assignments.length === 0) {
    return { beforePenalty: currentPenalty, afterPenalty: currentPenalty, acceptedMoves: 0 };
  }

  const rand = createSeededRandom(987654321);
  const maxIterations = Math.min(4500, Math.max(1200, ctx.assignments.length * 240));

  for (let iter = 0; iter < maxIterations; iter++) {
    if (Date.now() > deadlineMs) break;

    const doSwap = rand() < 0.45;
    if (!doSwap) {
      // Move 1: Relocate a single lesson to a free legal slot in the same section
      const asg = ctx.assignments[Math.floor(rand() * ctx.assignments.length)];
      const placed = st.asgSlots[asg.index];
      if (placed.length === 0) continue;

      const oldSlot = placed[Math.floor(rand() * placed.length)];
      const newSlot = asg.legalSlots[Math.floor(rand() * asg.legalSlots.length)];
      if (newSlot === oldSlot) continue;

      const tBase = asg.teacherIndex * ctx.numSlots;
      const sBase = asg.sectionIndex * ctx.numSlots;
      if (st.teacherBusy[tBase + newSlot] === 1 || st.sectionBusy[sBase + newSlot] === 1) {
        continue;
      }

      unplaceLesson(ctx, st, asg, oldSlot);
      placeLesson(ctx, st, asg, newSlot);

      const nextPenalty = evaluateGlobalPenalty(ctx, st).totalPenalty;
      if (nextPenalty < currentPenalty) {
        currentPenalty = nextPenalty;
        acceptedMoves++;
      } else {
        // Revert move
        unplaceLesson(ctx, st, asg, newSlot);
        placeLesson(ctx, st, asg, oldSlot);
      }
    } else {
      // Move 2: Swap two lessons inside the same section
      const secIdx = Math.floor(rand() * ctx.sections.length);
      const secBase = secIdx * ctx.numSlots;
      const slotA = Math.floor(rand() * ctx.numSlots);
      const slotB = Math.floor(rand() * ctx.numSlots);
      if (slotA === slotB) continue;

      const asgIdxA = st.sectionSlotAsg[secBase + slotA];
      const asgIdxB = st.sectionSlotAsg[secBase + slotB];
      if (asgIdxA === -1 || asgIdxB === -1 || asgIdxA === asgIdxB) continue;

      const asgA = ctx.assignments[asgIdxA];
      const asgB = ctx.assignments[asgIdxB];

      // Same teacher swapping within same section is always hard-valid (just changes subject timing)
      const sameTeacher = asgA.teacherIndex === asgB.teacherIndex;
      if (!sameTeacher) {
        // Check availability & clash for teacher A at slotB and teacher B at slotA
        if (
          ctx.teacherAvailableMask[asgA.teacherIndex][slotB] === 0 ||
          ctx.teacherAvailableMask[asgB.teacherIndex][slotA] === 0 ||
          st.teacherBusy[asgA.teacherIndex * ctx.numSlots + slotB] === 1 ||
          st.teacherBusy[asgB.teacherIndex * ctx.numSlots + slotA] === 1
        ) {
          continue;
        }
      }

      unplaceLesson(ctx, st, asgA, slotA);
      unplaceLesson(ctx, st, asgB, slotB);
      placeLesson(ctx, st, asgA, slotB);
      placeLesson(ctx, st, asgB, slotA);

      const nextPenalty = evaluateGlobalPenalty(ctx, st).totalPenalty;
      if (nextPenalty < currentPenalty) {
        currentPenalty = nextPenalty;
        acceptedMoves++;
      } else {
        // Revert swap
        unplaceLesson(ctx, st, asgA, slotB);
        unplaceLesson(ctx, st, asgB, slotA);
        placeLesson(ctx, st, asgA, slotA);
        placeLesson(ctx, st, asgB, slotB);
      }
    }
  }

  return {
    beforePenalty: initialEval.totalPenalty,
    afterPenalty: currentPenalty,
    acceptedMoves,
  };
}

function extractMasterSlots(ctx: SolverContext, st: PlacementState): TimetableSlot[] {
  const slots: TimetableSlot[] = [];
  for (const asg of ctx.assignments) {
    for (const slotIdx of st.asgSlots[asg.index]) {
      const dayIdx = Math.floor(slotIdx / ctx.periodsPerDay);
      const period = (slotIdx % ctx.periodsPerDay) + 1;
      slots.push({
        day: ctx.days[dayIdx],
        period,
        classId: asg.classId,
        sectionId: asg.sectionId,
        subjectId: asg.subjectId,
        teacherId: asg.teacherId,
        assignmentId: asg.id,
        roomNumber: asg.roomNumber,
      });
    }
  }

  const dayRank = new Map(ctx.days.map((d, i) => [d, i]));
  slots.sort(
    (a, b) =>
      a.classId.localeCompare(b.classId) ||
      a.sectionId.localeCompare(b.sectionId) ||
      (dayRank.get(a.day) ?? 0) - (dayRank.get(b.day) ?? 0) ||
      a.period - b.period
  );

  return slots;
}

/**
 * Independent post-solve verifier checking every mandatory hard constraint.
 */
export function verifyMasterTimetable(
  slots: TimetableSlot[],
  request: TimetableSolveRequest
): {
  report: TimetableVerificationReport;
  teacherConflicts: number;
  sectionConflicts: number;
  availabilityViolations: number;
} {
  const teacherById = new Map(request.teachers.map((t) => [t.id, t]));
  const allSections = buildAllSections(request.classes);
  const selectedKeySet =
    Array.isArray(request.selectedSectionKeys) && request.selectedSectionKeys.length > 0
      ? new Set(request.selectedSectionKeys)
      : new Set(allSections.map((s) => s.key));

  const scopedAssignments = request.assignments.filter((a) =>
    selectedKeySet.has(buildSectionKey(a.classId, a.sectionId))
  );

  const teacherSlotSet = new Set<string>();
  const sectionSlotSet = new Set<string>();
  let teacherConflicts = 0;
  let sectionConflicts = 0;
  let availabilityViolations = 0;
  let eligibilityViolations = 0;

  const placedByAssignment = new Map<string, number>();
  const placedByTeacher = new Map<string, number>();

  for (const slot of slots) {
    const tKey = `${slot.teacherId}::${slot.day}::${slot.period}`;
    if (teacherSlotSet.has(tKey)) {
      teacherConflicts++;
    } else {
      teacherSlotSet.add(tKey);
    }

    const sKey = `${slot.classId}::${slot.sectionId}::${slot.day}::${slot.period}`;
    if (sectionSlotSet.has(sKey)) {
      sectionConflicts++;
    } else {
      sectionSlotSet.add(sKey);
    }

    const teacher = teacherById.get(slot.teacherId);
    if (!teacher) {
      availabilityViolations++;
      eligibilityViolations++;
    } else {
      if (!isTeacherAvailable(teacher, slot.day, slot.period)) {
        availabilityViolations++;
      }
      if (
        !teacher.eligibleSubjectIds.includes(slot.subjectId) ||
        (teacher.eligibleClassIds.length > 0 &&
          !teacher.eligibleClassIds.includes(slot.classId))
      ) {
        eligibilityViolations++;
      }
    }

    if (slot.assignmentId) {
      placedByAssignment.set(
        slot.assignmentId,
        (placedByAssignment.get(slot.assignmentId) ?? 0) + 1
      );
    }
    placedByTeacher.set(
      slot.teacherId,
      (placedByTeacher.get(slot.teacherId) ?? 0) + 1
    );
  }

  let periodMismatches = 0;
  for (const asg of scopedAssignments) {
    const placed = placedByAssignment.get(asg.id) ?? 0;
    if (placed !== asg.requiredWeeklyPeriods) {
      periodMismatches++;
    }
  }

  let capViolations = 0;
  for (const [teacherId, total] of placedByTeacher.entries()) {
    const teacher = teacherById.get(teacherId);
    if (teacher && total > teacher.maxWeeklyPeriods) {
      capViolations++;
    }
  }

  const checks = [
    {
      name: 'No teacher double-bookings',
      passed: teacherConflicts === 0,
      detail:
        teacherConflicts === 0
          ? 'Zero teacher time-slot conflicts detected.'
          : `${teacherConflicts} teacher conflict(s) found.`,
    },
    {
      name: 'No class-section double-bookings',
      passed: sectionConflicts === 0,
      detail:
        sectionConflicts === 0
          ? 'Zero class-section time-slot conflicts detected.'
          : `${sectionConflicts} class-section conflict(s) found.`,
    },
    {
      name: 'Teacher eligibility respected',
      passed: eligibilityViolations === 0,
      detail:
        eligibilityViolations === 0
          ? 'All scheduled periods are taught by eligible teachers.'
          : `${eligibilityViolations} eligibility violation(s) found.`,
    },
    {
      name: 'Exact weekly subject periods met',
      passed: periodMismatches === 0,
      detail:
        periodMismatches === 0
          ? `All ${scopedAssignments.length} assignment(s) match required weekly periods.`
          : `${periodMismatches} assignment(s) have mismatched weekly periods.`,
    },
    {
      name: 'Teacher availability respected',
      passed: availabilityViolations === 0,
      detail:
        availabilityViolations === 0
          ? 'No lessons placed in unavailable teacher slots.'
          : `${availabilityViolations} unavailable-slot placement(s) found.`,
    },
    {
      name: 'Teacher weekly limits respected',
      passed: capViolations === 0,
      detail:
        capViolations === 0
          ? 'Every teacher stays within their maximum weekly period cap.'
          : `${capViolations} teacher(s) exceed maximum weekly limits.`,
    },
  ];

  return {
    report: {
      valid: checks.every((c) => c.passed),
      checks,
    },
    teacherConflicts,
    sectionConflicts,
    availabilityViolations,
  };
}

/**
 * Derives both Class-wise and Teacher-wise timetable views from the SAME master slots.
 */
export function buildDualTimetableViews(
  slots: TimetableSlot[],
  classes: SchoolClass[],
  subjects: Subject[],
  teachers: Teacher[],
  selectedSectionKeys?: string[]
): {
  classWiseTimetables: ClassSectionTimetableView[];
  teacherWiseTimetables: TeacherTimetableView[];
} {
  const subjectById = new Map(subjects.map((s) => [s.id, s]));
  const teacherById = new Map(teachers.map((t) => [t.id, t]));
  const classById = new Map(classes.map((c) => [c.id, c]));

  const classMap = new Map<string, ClassSectionTimetableView>();
  const allSections = buildAllSections(classes);
  const keyFilter =
    selectedSectionKeys && selectedSectionKeys.length > 0
      ? new Set(selectedSectionKeys)
      : null;

  for (const sec of allSections) {
    if (keyFilter && !keyFilter.has(sec.key)) continue;
    classMap.set(sec.key, {
      classId: sec.classId,
      className: sec.className,
      sectionId: sec.section.id,
      sectionName: sec.section.name,
      roomNumber: sec.section.roomNumber,
      totalWeeklyPeriods: 0,
      entries: [],
    });
  }

  const teacherMap = new Map<string, TeacherTimetableView>();
  for (const teacher of teachers) {
    teacherMap.set(teacher.id, {
      teacherId: teacher.id,
      teacherName: teacher.name,
      teacherCode: teacher.teacherCode,
      department: teacher.department,
      maxWeeklyPeriods: teacher.maxWeeklyPeriods,
      totalWeeklyPeriods: 0,
      entries: [],
    });
  }

  for (const slot of slots) {
    const cls = classById.get(slot.classId);
    const sec = cls?.sections.find((s) => s.id === slot.sectionId);
    const sub = subjectById.get(slot.subjectId);
    const tch = teacherById.get(slot.teacherId);

    const secKey = buildSectionKey(slot.classId, slot.sectionId);
    const clsView = classMap.get(secKey);
    if (clsView) {
      clsView.entries.push({
        day: slot.day,
        period: slot.period,
        subjectId: slot.subjectId,
        subjectName: sub?.name ?? 'Unknown Subject',
        subjectCode: sub?.code ?? '-',
        requiresLab: sub?.requiresLab ?? false,
        teacherId: slot.teacherId,
        teacherName: tch?.name ?? 'Unknown Teacher',
        teacherCode: tch?.teacherCode ?? '-',
        roomNumber: slot.roomNumber ?? sec?.roomNumber,
      });
      clsView.totalWeeklyPeriods += 1;
    }

    const tchView = teacherMap.get(slot.teacherId);
    if (tchView) {
      tchView.entries.push({
        day: slot.day,
        period: slot.period,
        classId: slot.classId,
        className: cls?.name ?? 'Unknown Class',
        sectionId: slot.sectionId,
        sectionName: sec?.name ?? '?',
        subjectId: slot.subjectId,
        subjectName: sub?.name ?? 'Unknown Subject',
        subjectCode: sub?.code ?? '-',
        requiresLab: sub?.requiresLab ?? false,
        roomNumber: slot.roomNumber ?? sec?.roomNumber,
      });
      tchView.totalWeeklyPeriods += 1;
    }
  }

  return {
    classWiseTimetables: Array.from(classMap.values()),
    teacherWiseTimetables: Array.from(teacherMap.values()),
  };
}

/**
 * Main entry point: validates feasibility, solves all hard constraints,
 * optimizes soft workload metrics, verifies invariants independently,
 * and returns the master timetable plus both derived views.
 */
export function solveTimetable(
  request: TimetableSolveRequest
): TimetableSolveResponse {
  const startTime = Date.now();
  const validation = validateTimetableRequest(request);

  if (!validation.feasible) {
    return {
      status: 'infeasible',
      errors: validation.errors,
      warnings: validation.warnings,
      message: `Cannot generate a valid timetable: ${validation.errors.length} blocking constraint issue(s) found.`,
    };
  }

  const ctx = buildSolverContext(request);
  const solveDeadline = startTime + 3500;
  const constructed = constructValidTimetable(ctx, solveDeadline);

  if (!constructed) {
    // Provide helpful diagnostic pointing to tightest teachers/sections
    const teacherLoad = new Map<string, number>();
    const sectionLoad = new Map<string, number>();
    for (const asg of ctx.assignments) {
      teacherLoad.set(asg.teacherId, (teacherLoad.get(asg.teacherId) ?? 0) + asg.requiredPeriods);
      sectionLoad.set(asg.sectionKey, (sectionLoad.get(asg.sectionKey) ?? 0) + asg.requiredPeriods);
    }

    const tightestTeacher = ctx.teachers
      .map((t, idx) => {
        const avail = ctx.teacherAvailableMask[idx].reduce((a, b) => a + b, 0);
        const req = teacherLoad.get(t.id) ?? 0;
        return { name: t.name, req, avail, slack: avail - req };
      })
      .filter((x) => x.req > 0)
      .sort((a, b) => a.slack - b.slack)[0];

    const detail = tightestTeacher
      ? `The solver could not find a clash-free combination within the time budget. Tightest constraint: ${tightestTeacher.name} (${tightestTeacher.req} required across ${tightestTeacher.avail} available slots). Consider loosening unavailable period overrides, adding periods per day, or redistributing assignments.`
      : 'The solver could not find a clash-free combination of teacher and section slots. Try increasing periods per day, adding working days, or easing teacher availability blocks.';

    return {
      status: 'infeasible',
      errors: [
        {
          id: 'solve-no-feasible-assignment',
          severity: 'error',
          category: 'Scheduling Feasibility',
          title: 'No conflict-free timetable could be constructed',
          detail,
          targetSection: 'assignments',
        },
      ],
      warnings: validation.warnings,
      message:
        'Unable to construct a conflict-free timetable with the current constraints. No partial or fake schedule was saved.',
    };
  }

  const optimizeDeadline = Date.now() + 900;
  const optResult = optimizeTimetable(ctx, constructed.state, optimizeDeadline);
  const finalEval = evaluateGlobalPenalty(ctx, constructed.state);
  const masterSlots = extractMasterSlots(ctx, constructed.state);
  const verification = verifyMasterTimetable(masterSlots, request);

  if (!verification.report.valid) {
    const failedChecks = verification.report.checks
      .filter((c) => !c.passed)
      .map((c) => ({
        id: `verify-fail-${c.name.toLowerCase().replace(/\s+/g, '-')}`,
        severity: 'error' as const,
        category: 'Verification Failure',
        title: c.name,
        detail: c.detail,
        targetSection: 'timetable' as const,
      }));

    return {
      status: 'infeasible',
      errors: failedChecks,
      warnings: validation.warnings,
      message: 'Generated schedule failed independent constraint verification and was rejected.',
    };
  }

  const scheduledTeacherIds = new Set(masterSlots.map((s) => s.teacherId));
  const scheduledSectionKeys = new Set(
    masterSlots.map((s) => buildSectionKey(s.classId, s.sectionId))
  );

  const metrics: TimetableOptimizationMetrics = {
    totalSlotsScheduled: masterSlots.length,
    totalRequiredPeriods: validation.summary.totalRequiredPeriods,
    totalTeachersScheduled: scheduledTeacherIds.size,
    totalSectionsScheduled: scheduledSectionKeys.size,
    teacherConflicts: verification.teacherConflicts,
    sectionConflicts: verification.sectionConflicts,
    availabilityViolations: verification.availabilityViolations,
    maxConsecutivePeriodsObserved: finalEval.maxConsecutiveObserved,
    maxConsecutiveLimit: ctx.maxConsecutive,
    consecutiveLimitExceedances: finalEval.consecutiveLimitExceedances,
    totalTeacherIdleGaps: finalEval.totalTeacherIdleGaps,
    subjectSpreadScore: finalEval.subjectSpreadScore,
    dailyBalanceScore: finalEval.dailyBalanceScore,
    penaltyBeforeOptimization: optResult.beforePenalty,
    penaltyAfterOptimization: optResult.afterPenalty,
    solverDurationMs: Date.now() - startTime,
    restartsUsed: constructed.restartsUsed,
    optimizationMovesAccepted: optResult.acceptedMoves,
  };

  const selectedKeys = ctx.sections.map((s) => s.key);
  const timetable: GeneratedTimetableRecord = {
    id: `tt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    academicYear: request.academicYear || request.settings.academicYear,
    weekId: request.weekId,
    weekLabel: request.weekLabel,
    generatedAt: new Date().toISOString(),
    status: 'draft',
    workingDays: [...request.settings.workingDays],
    periodsPerDay: request.settings.periodsPerDay,
    selectedSectionKeys: selectedKeys,
    slots: masterSlots,
    metrics,
    verification: verification.report,
    warnings: validation.warnings,
  };

  const views = buildDualTimetableViews(
    masterSlots,
    request.classes,
    request.subjects,
    request.teachers,
    selectedKeys
  );

  return {
    status: 'ok',
    timetable,
    classWiseTimetables: views.classWiseTimetables,
    teacherWiseTimetables: views.teacherWiseTimetables,
    errors: [],
    warnings: validation.warnings,
    message: `Successfully generated and verified ${masterSlots.length} weekly period(s) across ${scheduledSectionKeys.size} section(s) and ${scheduledTeacherIds.size} teacher(s) with zero hard-constraint conflicts.`,
  };
}
