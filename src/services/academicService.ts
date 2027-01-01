import {
  ActivityAction,
  ActivityEntityType,
  ActivityLog,
  AcademicSnapshot,
  ConflictReportItem,
  GeneratedTimetableRecord,
  SchoolClass,
  SchoolSettings,
  Section,
  SectionCoverageSummary,
  Subject,
  Teacher,
  TeacherWorkloadSummary,
  TeachingAssignment,
} from '@/src/types';
import { AcademicDatabaseState, createEmptyAcademicState } from '@/src/services/storage/DataRepository';
import { generateId } from '@/src/utils/formatters';

const MAX_ACTIVITY_LOGS = 60;

function createActivity(
  action: ActivityAction,
  entityType: ActivityEntityType,
  entityName: string,
  summary: string
): ActivityLog {
  return {
    id: generateId('act'),
    action,
    entityType,
    entityName,
    summary,
    timestamp: new Date().toISOString(),
  };
}

function appendActivity(
  logs: ActivityLog[],
  entry: ActivityLog
): ActivityLog[] {
  return [entry, ...logs].slice(0, MAX_ACTIVITY_LOGS);
}

export function computeTeacherWorkload(
  teacher: Teacher,
  assignments: TeachingAssignment[]
): TeacherWorkloadSummary {
  const relevant = assignments.filter((a) => a.teacherId === teacher.id);
  const assignedPeriods = relevant.reduce((sum, a) => sum + a.requiredWeeklyPeriods, 0);
  const remainingPeriods = teacher.maxWeeklyPeriods - assignedPeriods;
  const utilizationPercent =
    teacher.maxWeeklyPeriods > 0
      ? Math.round((assignedPeriods / teacher.maxWeeklyPeriods) * 100)
      : 0;

  let status: TeacherWorkloadSummary['status'] = 'optimal';
  if (assignedPeriods === 0) status = 'idle';
  else if (assignedPeriods > teacher.maxWeeklyPeriods) status = 'overloaded';
  else if (utilizationPercent >= 85) status = 'high';

  return {
    teacherId: teacher.id,
    assignedPeriods,
    maxWeeklyPeriods: teacher.maxWeeklyPeriods,
    remainingPeriods,
    utilizationPercent,
    assignmentCount: relevant.length,
    status,
  };
}

export function computeSectionCoverage(
  classId: string,
  sectionId: string,
  assignments: TeachingAssignment[],
  settings: SchoolSettings
): SectionCoverageSummary {
  const relevant = assignments.filter(
    (a) => a.classId === classId && a.sectionId === sectionId
  );
  const assignedPeriods = relevant.reduce((sum, a) => sum + a.requiredWeeklyPeriods, 0);
  const weeklyCapacity = settings.workingDays.length * settings.periodsPerDay;

  return {
    classId,
    sectionId,
    assignedPeriods,
    weeklyCapacity,
    remainingPeriods: weeklyCapacity - assignedPeriods,
    assignmentCount: relevant.length,
  };
}

export function detectSchedulingConflicts(
  state: AcademicDatabaseState
): ConflictReportItem[] {
  const issues: ConflictReportItem[] = [];
  const weeklyCapacity = state.settings.workingDays.length * state.settings.periodsPerDay;

  for (const teacher of state.teachers) {
    const workload = computeTeacherWorkload(teacher, state.assignments);
    if (workload.assignedPeriods > teacher.maxWeeklyPeriods) {
      issues.push({
        id: `cf-overload-${teacher.id}`,
        severity: 'error',
        category: 'Teacher Workload',
        title: `${teacher.name} exceeds weekly cap`,
        detail: `Assigned ${workload.assignedPeriods} periods vs. maximum ${teacher.maxWeeklyPeriods} periods per week.`,
        targetSection: 'teachers',
      });
    } else if (teacher.status === 'inactive' && workload.assignmentCount > 0) {
      issues.push({
        id: `cf-inactive-${teacher.id}`,
        severity: 'error',
        category: 'Inactive Faculty',
        title: `${teacher.name} is inactive with assignments`,
        detail: `This teacher still holds ${workload.assignmentCount} active assignment(s) totaling ${workload.assignedPeriods} weekly periods.`,
        targetSection: 'assignments',
      });
    }

    const availableDaysCount = Math.max(
      0,
      state.settings.workingDays.length - teacher.unavailableDays.length
    );
    const maxSlotsAvailable =
      availableDaysCount * state.settings.periodsPerDay -
      teacher.availabilityOverrides.filter((o) => o.status === 'unavailable').length;

    if (workload.assignedPeriods > Math.max(0, maxSlotsAvailable)) {
      issues.push({
        id: `cf-avail-${teacher.id}`,
        severity: 'error',
        category: 'Availability Constraint',
        title: `${teacher.name} lacks enough open slots`,
        detail: `Needs ${workload.assignedPeriods} periods, but only ${Math.max(0, maxSlotsAvailable)} period slot(s) are marked available.`,
        targetSection: 'teachers',
      });
    }
  }

  for (const cls of state.classes) {
    for (const sec of cls.sections) {
      const coverage = computeSectionCoverage(
        cls.id,
        sec.id,
        state.assignments,
        state.settings
      );
      if (coverage.assignedPeriods > weeklyCapacity) {
        issues.push({
          id: `cf-sec-over-${sec.id}`,
          severity: 'error',
          category: 'Section Capacity',
          title: `${cls.name} – Section ${sec.name} exceeds week capacity`,
          detail: `Assigned ${coverage.assignedPeriods} periods into a ${weeklyCapacity}-slot weekly grid.`,
          targetSection: 'assignments',
        });
      } else if (coverage.assignmentCount === 0) {
        issues.push({
          id: `cf-sec-empty-${sec.id}`,
          severity: 'warning',
          category: 'Missing Assignments',
          title: `${cls.name} – Section ${sec.name} has no subjects mapped`,
          detail: 'Add teaching assignments before running timetable generation.',
          targetSection: 'assignments',
        });
      } else if (coverage.remainingPeriods > weeklyCapacity * 0.5) {
        issues.push({
          id: `cf-sec-low-${sec.id}`,
          severity: 'info',
          category: 'Partial Coverage',
          title: `${cls.name} – Section ${sec.name} has ${coverage.remainingPeriods} open slot(s)`,
          detail: `Currently ${coverage.assignedPeriods} of ${weeklyCapacity} weekly periods are assigned.`,
          targetSection: 'assignments',
        });
      }
    }
  }

  for (const sub of state.subjects) {
    if (sub.status !== 'active') continue;
    const eligibleCount = state.teachers.filter(
      (t) => t.status === 'active' && t.eligibleSubjectIds.includes(sub.id)
    ).length;
    if (eligibleCount === 0) {
      issues.push({
        id: `cf-sub-notchr-${sub.id}`,
        severity: 'warning',
        category: 'Subject Eligibility',
        title: `${sub.name} (${sub.code}) has no eligible teacher`,
        detail: 'Assign at least one active teacher to this subject in Teacher Management.',
        targetSection: 'teachers',
      });
    }
  }

  return issues;
}

export const academicService = {
  getAdapterInfo() {
    return {
      adapterName: 'Firebase Cloud Firestore',
      isRemoteConnected: true,
    };
  },

  loadState(): AcademicDatabaseState {
    return createEmptyAcademicState();
  },

  saveState(state: AcademicDatabaseState): AcademicDatabaseState {
    return state;
  },

  addTeacher(
    state: AcademicDatabaseState,
    payload: Omit<Teacher, 'id' | 'createdAt' | 'updatedAt'>
  ): { state: AcademicDatabaseState; teacher: Teacher } {
    const timestamp = new Date().toISOString();
    const teacher: Teacher = {
      ...payload,
      teacherCode: payload.teacherCode.trim().toUpperCase(),
      name: payload.name.trim(),
      email: payload.email?.trim() || undefined,
      id: generateId('tch'),
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    const next: AcademicDatabaseState = {
      ...state,
      teachers: [teacher, ...state.teachers],
      activities: appendActivity(
        state.activities,
        createActivity(
          'created',
          'teacher',
          teacher.name,
          `Added faculty profile ${teacher.teacherCode} (${teacher.department}).`
        )
      ),
    };
    return { state: this.saveState(next), teacher };
  },

  updateTeacher(
    state: AcademicDatabaseState,
    teacherId: string,
    updates: Partial<Omit<Teacher, 'id' | 'createdAt' | 'updatedAt'>>
  ): AcademicDatabaseState {
    const existing = state.teachers.find((t) => t.id === teacherId);
    if (!existing) return state;

    const updated: Teacher = {
      ...existing,
      ...updates,
      teacherCode: (updates.teacherCode ?? existing.teacherCode).trim().toUpperCase(),
      name: (updates.name ?? existing.name).trim(),
      email: (updates.email ?? existing.email ?? '').trim() || undefined,
      updatedAt: new Date().toISOString(),
    };

    const next: AcademicDatabaseState = {
      ...state,
      teachers: state.teachers.map((t) => (t.id === teacherId ? updated : t)),
      activities: appendActivity(
        state.activities,
        createActivity(
          'updated',
          'teacher',
          updated.name,
          `Updated profile, eligibility, or weekly availability for ${updated.teacherCode}.`
        )
      ),
    };
    return this.saveState(next);
  },

  deleteTeacher(state: AcademicDatabaseState, teacherId: string): AcademicDatabaseState {
    const target = state.teachers.find((t) => t.id === teacherId);
    if (!target) return state;

    const removedAssignments = state.assignments.filter((a) => a.teacherId === teacherId).length;
    const nextClasses = state.classes.map((cls) => ({
      ...cls,
      sections: cls.sections.map((sec) =>
        sec.classTeacherId === teacherId ? { ...sec, classTeacherId: undefined } : sec
      ),
    }));

    const next: AcademicDatabaseState = {
      ...state,
      teachers: state.teachers.filter((t) => t.id !== teacherId),
      classes: nextClasses,
      assignments: state.assignments.filter((a) => a.teacherId !== teacherId),
      activities: appendActivity(
        state.activities,
        createActivity(
          'deleted',
          'teacher',
          target.name,
          removedAssignments > 0
            ? `Removed teacher and cleared ${removedAssignments} linked assignment(s).`
            : `Removed faculty profile ${target.teacherCode}.`
        )
      ),
    };
    return this.saveState(next);
  },

  addSubject(
    state: AcademicDatabaseState,
    payload: Omit<Subject, 'id' | 'createdAt' | 'updatedAt'>
  ): { state: AcademicDatabaseState; subject: Subject } {
    const timestamp = new Date().toISOString();
    const subject: Subject = {
      ...payload,
      code: payload.code.trim().toUpperCase(),
      name: payload.name.trim(),
      id: generateId('sub'),
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    const next: AcademicDatabaseState = {
      ...state,
      subjects: [...state.subjects, subject],
      activities: appendActivity(
        state.activities,
        createActivity(
          'created',
          'subject',
          subject.name,
          `Added subject ${subject.code} (${subject.defaultWeeklyPeriods} default periods/week).`
        )
      ),
    };
    return { state: this.saveState(next), subject };
  },

  updateSubject(
    state: AcademicDatabaseState,
    subjectId: string,
    updates: Partial<Omit<Subject, 'id' | 'createdAt' | 'updatedAt'>>
  ): AcademicDatabaseState {
    const existing = state.subjects.find((s) => s.id === subjectId);
    if (!existing) return state;

    const updated: Subject = {
      ...existing,
      ...updates,
      code: (updates.code ?? existing.code).trim().toUpperCase(),
      name: (updates.name ?? existing.name).trim(),
      updatedAt: new Date().toISOString(),
    };

    const next: AcademicDatabaseState = {
      ...state,
      subjects: state.subjects.map((s) => (s.id === subjectId ? updated : s)),
      activities: appendActivity(
        state.activities,
        createActivity(
          'updated',
          'subject',
          updated.name,
          `Updated subject details for ${updated.code}.`
        )
      ),
    };
    return this.saveState(next);
  },

  deleteSubject(state: AcademicDatabaseState, subjectId: string): AcademicDatabaseState {
    const target = state.subjects.find((s) => s.id === subjectId);
    if (!target) return state;

    const removedAssignments = state.assignments.filter((a) => a.subjectId === subjectId).length;
    const nextTeachers = state.teachers.map((t) => ({
      ...t,
      eligibleSubjectIds: t.eligibleSubjectIds.filter((id) => id !== subjectId),
    }));

    const next: AcademicDatabaseState = {
      ...state,
      subjects: state.subjects.filter((s) => s.id !== subjectId),
      teachers: nextTeachers,
      assignments: state.assignments.filter((a) => a.subjectId !== subjectId),
      activities: appendActivity(
        state.activities,
        createActivity(
          'deleted',
          'subject',
          target.name,
          removedAssignments > 0
            ? `Removed ${target.code} and cleared ${removedAssignments} linked assignment(s).`
            : `Removed subject ${target.code} from catalog.`
        )
      ),
    };
    return this.saveState(next);
  },

  addClass(
    state: AcademicDatabaseState,
    payload: { name: string; numericLevel: number; academicTrack?: string; initialSections?: string[] }
  ): { state: AcademicDatabaseState; schoolClass: SchoolClass } {
    const timestamp = new Date().toISOString();
    const classId = generateId('cls');
    const sections: Section[] = (payload.initialSections ?? []).map((secName, idx) => ({
      id: generateId('sec'),
      name: secName.trim().toUpperCase(),
      roomNumber: `R-${payload.numericLevel}0${idx + 1}`,
      capacity: 35,
    }));

    const schoolClass: SchoolClass = {
      id: classId,
      name: payload.name.trim(),
      numericLevel: payload.numericLevel,
      academicTrack: payload.academicTrack?.trim() || undefined,
      sections,
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    const nextClasses = [...state.classes, schoolClass].sort(
      (a, b) => a.numericLevel - b.numericLevel || a.name.localeCompare(b.name)
    );

    const next: AcademicDatabaseState = {
      ...state,
      classes: nextClasses,
      activities: appendActivity(
        state.activities,
        createActivity(
          'created',
          'class',
          schoolClass.name,
          sections.length > 0
            ? `Created class with ${sections.length} initial section(s).`
            : 'Created class entry.'
        )
      ),
    };
    return { state: this.saveState(next), schoolClass };
  },

  updateClass(
    state: AcademicDatabaseState,
    classId: string,
    updates: { name: string; numericLevel: number; academicTrack?: string }
  ): AcademicDatabaseState {
    const existing = state.classes.find((c) => c.id === classId);
    if (!existing) return state;

    const updated: SchoolClass = {
      ...existing,
      name: updates.name.trim(),
      numericLevel: updates.numericLevel,
      academicTrack: updates.academicTrack?.trim() || undefined,
      updatedAt: new Date().toISOString(),
    };

    const nextClasses = state.classes
      .map((c) => (c.id === classId ? updated : c))
      .sort((a, b) => a.numericLevel - b.numericLevel || a.name.localeCompare(b.name));

    const next: AcademicDatabaseState = {
      ...state,
      classes: nextClasses,
      activities: appendActivity(
        state.activities,
        createActivity('updated', 'class', updated.name, 'Updated class details.')
      ),
    };
    return this.saveState(next);
  },

  deleteClass(state: AcademicDatabaseState, classId: string): AcademicDatabaseState {
    const target = state.classes.find((c) => c.id === classId);
    if (!target) return state;

    const removedAssignments = state.assignments.filter((a) => a.classId === classId).length;
    const nextTeachers = state.teachers.map((t) => ({
      ...t,
      eligibleClassIds: t.eligibleClassIds.filter((id) => id !== classId),
    }));

    const next: AcademicDatabaseState = {
      ...state,
      classes: state.classes.filter((c) => c.id !== classId),
      teachers: nextTeachers,
      assignments: state.assignments.filter((a) => a.classId !== classId),
      activities: appendActivity(
        state.activities,
        createActivity(
          'deleted',
          'class',
          target.name,
          removedAssignments > 0
            ? `Deleted class, ${target.sections.length} section(s), and ${removedAssignments} assignment(s).`
            : `Deleted class and ${target.sections.length} section(s).`
        )
      ),
    };
    return this.saveState(next);
  },

  addSection(
    state: AcademicDatabaseState,
    classId: string,
    payload: Omit<Section, 'id'>
  ): AcademicDatabaseState {
    const targetClass = state.classes.find((c) => c.id === classId);
    if (!targetClass) return state;

    const section: Section = {
      ...payload,
      id: generateId('sec'),
      name: payload.name.trim(),
      roomNumber: payload.roomNumber.trim(),
    };

    const nextClasses = state.classes.map((c) =>
      c.id === classId
        ? {
            ...c,
            sections: [...c.sections, section].sort((a, b) =>
              a.name.localeCompare(b.name)
            ),
            updatedAt: new Date().toISOString(),
          }
        : c
    );

    const next: AcademicDatabaseState = {
      ...state,
      classes: nextClasses,
      activities: appendActivity(
        state.activities,
        createActivity(
          'created',
          'section',
          `${targetClass.name} – ${section.name}`,
          `Added section in room ${section.roomNumber} (capacity ${section.capacity}).`
        )
      ),
    };
    return this.saveState(next);
  },

  updateSection(
    state: AcademicDatabaseState,
    classId: string,
    sectionId: string,
    updates: Omit<Section, 'id'>
  ): AcademicDatabaseState {
    const targetClass = state.classes.find((c) => c.id === classId);
    if (!targetClass) return state;

    const nextClasses = state.classes.map((c) =>
      c.id === classId
        ? {
            ...c,
            sections: c.sections
              .map((s) =>
                s.id === sectionId
                  ? {
                      ...s,
                      ...updates,
                      name: updates.name.trim(),
                      roomNumber: updates.roomNumber.trim(),
                    }
                  : s
              )
              .sort((a, b) => a.name.localeCompare(b.name)),
            updatedAt: new Date().toISOString(),
          }
        : c
    );

    const next: AcademicDatabaseState = {
      ...state,
      classes: nextClasses,
      activities: appendActivity(
        state.activities,
        createActivity(
          'updated',
          'section',
          `${targetClass.name} – ${updates.name.trim()}`,
          `Updated room allocation and section configuration.`
        )
      ),
    };
    return this.saveState(next);
  },

  deleteSection(
    state: AcademicDatabaseState,
    classId: string,
    sectionId: string
  ): AcademicDatabaseState {
    const targetClass = state.classes.find((c) => c.id === classId);
    const targetSection = targetClass?.sections.find((s) => s.id === sectionId);
    if (!targetClass || !targetSection) return state;

    const removedAssignments = state.assignments.filter(
      (a) => a.classId === classId && a.sectionId === sectionId
    ).length;

    const nextClasses = state.classes.map((c) =>
      c.id === classId
        ? {
            ...c,
            sections: c.sections.filter((s) => s.id !== sectionId),
            updatedAt: new Date().toISOString(),
          }
        : c
    );

    const next: AcademicDatabaseState = {
      ...state,
      classes: nextClasses,
      assignments: state.assignments.filter(
        (a) => !(a.classId === classId && a.sectionId === sectionId)
      ),
      activities: appendActivity(
        state.activities,
        createActivity(
          'deleted',
          'section',
          `${targetClass.name} – ${targetSection.name}`,
          removedAssignments > 0
            ? `Removed section and cleared ${removedAssignments} linked assignment(s).`
            : 'Removed section from class.'
        )
      ),
    };
    return this.saveState(next);
  },

  addAssignment(
    state: AcademicDatabaseState,
    payload: Omit<TeachingAssignment, 'id' | 'createdAt' | 'updatedAt'>
  ): { state: AcademicDatabaseState; assignment: TeachingAssignment } {
    const timestamp = new Date().toISOString();
    const assignment: TeachingAssignment = {
      ...payload,
      notes: payload.notes?.trim() || undefined,
      id: generateId('asg'),
      createdAt: timestamp,
      updatedAt: timestamp,
    };

    const cls = state.classes.find((c) => c.id === payload.classId);
    const sec = cls?.sections.find((s) => s.id === payload.sectionId);
    const sub = state.subjects.find((s) => s.id === payload.subjectId);
    const tch = state.teachers.find((t) => t.id === payload.teacherId);

    const label = `${cls?.name ?? 'Class'} – ${sec?.name ?? '?'} · ${sub?.name ?? 'Subject'}`;
    const next: AcademicDatabaseState = {
      ...state,
      assignments: [assignment, ...state.assignments],
      activities: appendActivity(
        state.activities,
        createActivity(
          'created',
          'assignment',
          label,
          `Assigned ${tch?.name ?? 'teacher'} for ${assignment.requiredWeeklyPeriods} weekly period(s).`
        )
      ),
    };
    return { state: this.saveState(next), assignment };
  },

  addAssignmentsBatch(
    state: AcademicDatabaseState,
    items: Array<Omit<TeachingAssignment, 'id' | 'createdAt' | 'updatedAt'>>
  ): AcademicDatabaseState {
    if (items.length === 0) return state;
    const timestamp = new Date().toISOString();
    const created: TeachingAssignment[] = items.map((item) => ({
      ...item,
      notes: item.notes?.trim() || undefined,
      id: generateId('asg'),
      createdAt: timestamp,
      updatedAt: timestamp,
    }));

    const totalPeriods = created.reduce((sum, a) => sum + a.requiredWeeklyPeriods, 0);
    const next: AcademicDatabaseState = {
      ...state,
      assignments: [...created, ...state.assignments],
      activities: appendActivity(
        state.activities,
        createActivity(
          'created',
          'assignment',
          `${created.length} Teaching Assignment(s)`,
          `Saved ${created.length} queued assignment(s) totaling ${totalPeriods} weekly periods.`
        )
      ),
    };
    return this.saveState(next);
  },

  updateAssignment(
    state: AcademicDatabaseState,
    assignmentId: string,
    updates: Partial<Omit<TeachingAssignment, 'id' | 'createdAt' | 'updatedAt'>>
  ): AcademicDatabaseState {
    const existing = state.assignments.find((a) => a.id === assignmentId);
    if (!existing) return state;

    const updated: TeachingAssignment = {
      ...existing,
      ...updates,
      notes: updates.notes !== undefined ? updates.notes.trim() || undefined : existing.notes,
      updatedAt: new Date().toISOString(),
    };

    const cls = state.classes.find((c) => c.id === updated.classId);
    const sec = cls?.sections.find((s) => s.id === updated.sectionId);
    const sub = state.subjects.find((s) => s.id === updated.subjectId);
    const tch = state.teachers.find((t) => t.id === updated.teacherId);

    const next: AcademicDatabaseState = {
      ...state,
      assignments: state.assignments.map((a) => (a.id === assignmentId ? updated : a)),
      activities: appendActivity(
        state.activities,
        createActivity(
          'updated',
          'assignment',
          `${cls?.name ?? 'Class'} – ${sec?.name ?? '?'} · ${sub?.name ?? 'Subject'}`,
          `Updated to ${tch?.name ?? 'teacher'} (${updated.requiredWeeklyPeriods} periods/week).`
        )
      ),
    };
    return this.saveState(next);
  },

  deleteAssignment(state: AcademicDatabaseState, assignmentId: string): AcademicDatabaseState {
    const target = state.assignments.find((a) => a.id === assignmentId);
    if (!target) return state;

    const cls = state.classes.find((c) => c.id === target.classId);
    const sec = cls?.sections.find((s) => s.id === target.sectionId);
    const sub = state.subjects.find((s) => s.id === target.subjectId);

    const next: AcademicDatabaseState = {
      ...state,
      assignments: state.assignments.filter((a) => a.id !== assignmentId),
      activities: appendActivity(
        state.activities,
        createActivity(
          'deleted',
          'assignment',
          `${cls?.name ?? 'Class'} – ${sec?.name ?? '?'} · ${sub?.name ?? 'Subject'}`,
          `Removed assignment (${target.requiredWeeklyPeriods} periods/week).`
        )
      ),
    };
    return this.saveState(next);
  },

  updateSettings(
    state: AcademicDatabaseState,
    settings: Omit<SchoolSettings, 'updatedAt'>
  ): AcademicDatabaseState {
    const updated: SchoolSettings = {
      ...settings,
      schoolName: settings.schoolName.trim(),
      academicYear: settings.academicYear.trim(),
      updatedAt: new Date().toISOString(),
    };

    const next: AcademicDatabaseState = {
      ...state,
      settings: updated,
      activities: appendActivity(
        state.activities,
        createActivity(
          'updated',
          'settings',
          'Academic Schedule Policy',
          `Configured ${updated.workingDays.length} working days, ${updated.periodsPerDay} periods/day (${updated.periodDurationMinutes} min).`
        )
      ),
    };
    return this.saveState(next);
  },

  saveGeneratedTimetable(
    state: AcademicDatabaseState,
    record: GeneratedTimetableRecord
  ): AcademicDatabaseState {
    const next: AcademicDatabaseState = {
      ...state,
      generatedTimetable: record,
      activities: appendActivity(
        state.activities,
        createActivity(
          'generated',
          'timetable',
          record.weekLabel ? `Timetable · ${record.weekLabel}` : 'Master Timetable',
          `Generated and verified ${record.metrics.totalSlotsScheduled} periods across ${record.metrics.totalSectionsScheduled} section(s) and ${record.metrics.totalTeachersScheduled} teacher(s).`
        )
      ),
    };
    return this.saveState(next);
  },

  clearGeneratedTimetable(state: AcademicDatabaseState): AcademicDatabaseState {
    const next: AcademicDatabaseState = {
      ...state,
      generatedTimetable: null,
      activities: appendActivity(
        state.activities,
        createActivity(
          'deleted',
          'timetable',
          'Master Timetable',
          'Cleared the saved generated timetable.'
        )
      ),
    };
    return this.saveState(next);
  },

  clearAll(currentSettings: SchoolSettings): AcademicDatabaseState {
    return {
      ...createEmptyAcademicState(currentSettings),
      activities: [
        createActivity(
          'reset',
          'system',
          'School Workspace',
          'Cleared all workspace records while preserving schedule settings.'
        ),
      ],
    };
  },

  exportSnapshot(state: AcademicDatabaseState): {
    snapshot: AcademicSnapshot;
    nextState: AcademicDatabaseState;
  } {
    const snapshot: AcademicSnapshot = {
      version: 1,
      exportedAt: new Date().toISOString(),
      teachers: state.teachers,
      subjects: state.subjects,
      classes: state.classes,
      assignments: state.assignments,
      activities: state.activities,
      settings: state.settings,
    };

    const nextState: AcademicDatabaseState = {
      ...state,
      activities: appendActivity(
        state.activities,
        createActivity(
          'exported',
          'system',
          'Configuration Snapshot',
          `Exported JSON backup (${state.teachers.length} teachers, ${state.subjects.length} subjects, ${state.assignments.length} assignments).`
        )
      ),
    };
    this.saveState(nextState);

    return { snapshot, nextState };
  },
};
