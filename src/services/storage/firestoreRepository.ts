import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import {
  ActivityLog,
  AssistantMessage,
  GeneratedTimetableRecord,
  SchoolClass,
  SchoolSettings,
  Section,
  Subject,
  Teacher,
  TeachingAssignment,
  UserProfile,
  WorkspaceRecord,
} from '@/src/types';
import { createDefaultSettings } from '@/src/data/seedData';
import { db } from '@/src/services/database/firebase';
import {
  handleFirestoreError,
  OperationType,
} from '@/src/services/database/firestoreError';
import {
  AcademicDatabaseState,
  createEmptyAcademicState,
} from '@/src/services/storage/DataRepository';

/**
 * Removes keys with `undefined` values recursively so Firestore never rejects writes.
 */
export function stripUndefined<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (value !== null && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value);
    if (proto !== Object.prototype && proto !== null) {
      return value;
    }
    const result: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v !== undefined) {
        result[k] = stripUndefined(v);
      }
    }
    return result as T;
  }
  return value;
}

function toIsoString(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (typeof val === 'string' && val.length > 0) {
    return val;
  }
  return new Date().toISOString();
}

function getWorkspaceId(uid: string): string {
  return `ws-${uid}`;
}

function clampInt(val: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(val)) return fallback;
  return Math.max(min, Math.min(max, Math.round(val)));
}

function buildSettingsPayload(
  uid: string,
  workspaceId: string,
  settings: Omit<SchoolSettings, 'updatedAt'>
) {
  const periodsPerDay = clampInt(settings.periodsPerDay, 4, 12, 8);
  const lunchBreakAfterPeriod = clampInt(
    settings.lunchBreakAfterPeriod,
    1,
    Math.max(1, periodsPerDay - 1),
    Math.min(4, Math.max(1, periodsPerDay - 1))
  );

  const payload: Record<string, unknown> = {
    ownerId: uid,
    workspaceId,
    schoolName: (settings.schoolName ?? '').trim().slice(0, 160),
    academicYear: (settings.academicYear ?? '2026–2027').trim().slice(0, 40),
    workingDays:
      settings.workingDays.length > 0
        ? settings.workingDays
        : ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    periodsPerDay,
    periodDurationMinutes: clampInt(settings.periodDurationMinutes, 25, 90, 45),
    schoolStartTime: (settings.schoolStartTime || '08:00').slice(0, 10),
    lunchBreakAfterPeriod,
    lunchDurationMinutes: clampInt(settings.lunchDurationMinutes, 15, 90, 35),
    maxConsecutivePeriodsPerTeacher: clampInt(
      settings.maxConsecutivePeriodsPerTeacher,
      1,
      6,
      3
    ),
    updatedAt: serverTimestamp(),
  };

  if (
    settings.shortBreakAfterPeriod !== undefined &&
    Number.isFinite(settings.shortBreakAfterPeriod)
  ) {
    payload.shortBreakAfterPeriod = clampInt(
      settings.shortBreakAfterPeriod,
      0,
      Math.max(0, periodsPerDay - 1),
      0
    );
  }
  if (
    settings.shortBreakDurationMinutes !== undefined &&
    Number.isFinite(settings.shortBreakDurationMinutes)
  ) {
    payload.shortBreakDurationMinutes = clampInt(
      settings.shortBreakDurationMinutes,
      5,
      45,
      15
    );
  }
  if (settings.schoolAddress?.trim()) {
    payload.schoolAddress = settings.schoolAddress.trim().slice(0, 300);
  }
  if (settings.schoolPhone?.trim()) {
    payload.schoolPhone = settings.schoolPhone.trim().slice(0, 40);
  }
  if (settings.principalName?.trim()) {
    payload.principalName = settings.principalName.trim().slice(0, 120);
  }
  if (settings.logoDataUrl && settings.logoDataUrl.length <= 150000) {
    payload.logoDataUrl = settings.logoDataUrl;
  }

  return payload;
}

function buildTeacherPayload(
  uid: string,
  workspaceId: string,
  teacher: Teacher,
  includeCreatedAt: boolean
) {
  const payload: Record<string, unknown> = {
    id: teacher.id,
    ownerId: uid,
    workspaceId,
    teacherCode: teacher.teacherCode.trim().toUpperCase().slice(0, 40),
    name: teacher.name.trim().slice(0, 140),
    department: teacher.department.trim().slice(0, 80),
    qualifications: teacher.qualifications.slice(0, 25),
    specializations: teacher.specializations.slice(0, 25),
    eligibleSubjectIds: teacher.eligibleSubjectIds.slice(0, 60),
    eligibleClassIds: teacher.eligibleClassIds.slice(0, 40),
    maxWeeklyPeriods: clampInt(teacher.maxWeeklyPeriods, 1, 48, 24),
    unavailableDays: teacher.unavailableDays.slice(0, 6),
    availabilityOverrides: stripUndefined(teacher.availabilityOverrides.slice(0, 72)),
    status: teacher.status,
    updatedAt: serverTimestamp(),
  };
  if (includeCreatedAt) {
    payload.createdAt = serverTimestamp();
  }
  if (teacher.email?.trim()) {
    payload.email = teacher.email.trim().slice(0, 200);
  }
  if (teacher.phone?.trim()) {
    payload.phone = teacher.phone.trim().slice(0, 40);
  }
  return payload;
}

function buildSubjectPayload(
  uid: string,
  workspaceId: string,
  subject: Subject,
  includeCreatedAt: boolean
) {
  const payload: Record<string, unknown> = {
    id: subject.id,
    ownerId: uid,
    workspaceId,
    code: subject.code.trim().toUpperCase().slice(0, 40),
    name: subject.name.trim().slice(0, 140),
    department: subject.department.trim().slice(0, 80),
    defaultWeeklyPeriods: clampInt(subject.defaultWeeklyPeriods, 1, 15, 4),
    requiresLab: Boolean(subject.requiresLab),
    status: subject.status,
    updatedAt: serverTimestamp(),
  };
  if (includeCreatedAt) {
    payload.createdAt = serverTimestamp();
  }
  if (subject.applicableClassIds && subject.applicableClassIds.length > 0) {
    payload.applicableClassIds = subject.applicableClassIds.slice(0, 40);
  }
  if (subject.description?.trim()) {
    payload.description = subject.description.trim().slice(0, 500);
  }
  return payload;
}

function buildClassPayload(
  uid: string,
  workspaceId: string,
  schoolClass: SchoolClass,
  includeCreatedAt: boolean
) {
  const payload: Record<string, unknown> = {
    id: schoolClass.id,
    ownerId: uid,
    workspaceId,
    name: schoolClass.name.trim().slice(0, 100),
    numericLevel: clampInt(schoolClass.numericLevel, 1, 16, 1),
    sections: stripUndefined(schoolClass.sections.slice(0, 30)),
    updatedAt: serverTimestamp(),
  };
  if (includeCreatedAt) {
    payload.createdAt = serverTimestamp();
  }
  if (schoolClass.academicTrack?.trim()) {
    payload.academicTrack = schoolClass.academicTrack.trim().slice(0, 120);
  }
  return payload;
}

function buildSectionDocPayload(
  uid: string,
  workspaceId: string,
  classId: string,
  section: Section
) {
  const payload: Record<string, unknown> = {
    id: section.id,
    ownerId: uid,
    workspaceId,
    classId,
    name: section.name.trim().slice(0, 40),
    roomNumber: (section.roomNumber.trim() || 'TBD').slice(0, 40),
    capacity: clampInt(section.capacity, 5, 120, 35),
    updatedAt: serverTimestamp(),
  };
  if (section.classTeacherId?.trim()) {
    payload.classTeacherId = section.classTeacherId.trim().slice(0, 128);
  }
  return payload;
}

function buildAssignmentPayload(
  uid: string,
  workspaceId: string,
  assignment: TeachingAssignment,
  includeCreatedAt: boolean
) {
  const payload: Record<string, unknown> = {
    id: assignment.id,
    ownerId: uid,
    workspaceId,
    classId: assignment.classId,
    sectionId: assignment.sectionId,
    subjectId: assignment.subjectId,
    teacherId: assignment.teacherId,
    requiredWeeklyPeriods: clampInt(assignment.requiredWeeklyPeriods, 1, 15, 4),
    updatedAt: serverTimestamp(),
  };
  if (includeCreatedAt) {
    payload.createdAt = serverTimestamp();
  }
  if (assignment.notes?.trim()) {
    payload.notes = assignment.notes.trim().slice(0, 400);
  }
  return payload;
}

/**
 * Ensures the signed-in Google account has exactly one UserProfile and one
 * deterministic isolated Workspace (`ws-${uid}`), with zero demo/sample records.
 */
export async function ensureUserAndWorkspace(firebaseUser: User): Promise<{
  userProfile: UserProfile;
  workspace: WorkspaceRecord;
}> {
  const uid = firebaseUser.uid;
  const workspaceId = getWorkspaceId(uid);
  const userRef = doc(db, 'users', uid);
  const wsRef = doc(db, 'workspaces', workspaceId);
  const settingsRef = doc(db, 'workspaces', workspaceId, 'settings', 'default');

  const safeEmail = (firebaseUser.email ?? `${uid}@google.local`).trim().slice(0, 200);
  const fallbackName = safeEmail.split('@')[0] || 'Administrator';
  const safeDisplayName = (firebaseUser.displayName?.trim() || fallbackName).slice(0, 120);
  const safePhoto =
    firebaseUser.photoURL && firebaseUser.photoURL.length <= 500
      ? firebaseUser.photoURL
      : undefined;

  let userSnap;
  try {
    userSnap = await getDoc(userRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `users/${uid}`);
  }

  let wsSnap;
  try {
    wsSnap = await getDoc(wsRef);
  } catch (err) {
    handleFirestoreError(err, OperationType.GET, `workspaces/${workspaceId}`);
  }

  const nowIso = new Date().toISOString();

  if (!userSnap.exists() || !wsSnap.exists()) {
    try {
      const batch = writeBatch(db);
      if (!userSnap.exists()) {
        batch.set(
          userRef,
          stripUndefined({
            uid,
            email: safeEmail,
            displayName: safeDisplayName,
            photoURL: safePhoto,
            workspaceId,
            role: 'admin',
            setupCompleted: wsSnap.exists()
              ? Boolean(wsSnap.data()?.setupCompleted)
              : false,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          })
        );
      }

      if (!wsSnap.exists()) {
        batch.set(wsRef, {
          workspaceId,
          ownerId: uid,
          schoolName: '',
          academicYear: '2026–2027',
          setupCompleted: false,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      await batch.commit();

      // Create clean empty default settings document once workspace exists
      const settingsSnap = await getDoc(settingsRef);
      if (!settingsSnap.exists()) {
        const defaults = createDefaultSettings();
        await setDoc(settingsRef, buildSettingsPayload(uid, workspaceId, defaults));
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}`);
    }

    const freshUserSnap = await getDoc(userRef);
    const freshWsSnap = await getDoc(wsRef);
    const uData = freshUserSnap.data() ?? {};
    const wData = freshWsSnap.data() ?? {};

    return {
      userProfile: {
        uid,
        email: String(uData.email ?? safeEmail),
        displayName: String(uData.displayName ?? safeDisplayName),
        photoURL: typeof uData.photoURL === 'string' ? uData.photoURL : safePhoto,
        workspaceId,
        role: 'admin',
        setupCompleted: Boolean(uData.setupCompleted),
        createdAt: toIsoString(uData.createdAt ?? nowIso),
        updatedAt: toIsoString(uData.updatedAt ?? nowIso),
      },
      workspace: {
        workspaceId,
        ownerId: uid,
        schoolName: String(wData.schoolName ?? ''),
        academicYear: String(wData.academicYear ?? '2026–2027'),
        schoolAddress:
          typeof wData.schoolAddress === 'string' ? wData.schoolAddress : undefined,
        schoolPhone:
          typeof wData.schoolPhone === 'string' ? wData.schoolPhone : undefined,
        principalName:
          typeof wData.principalName === 'string' ? wData.principalName : undefined,
        logoDataUrl:
          typeof wData.logoDataUrl === 'string' ? wData.logoDataUrl : undefined,
        setupCompleted: Boolean(wData.setupCompleted),
        createdAt: toIsoString(wData.createdAt ?? nowIso),
        updatedAt: toIsoString(wData.updatedAt ?? nowIso),
      },
    };
  }

  // Subsequent login: refresh profile photo/displayName if changed without touching setupCompleted
  const uData = userSnap.data();
  const wData = wsSnap.data();
  const needsProfileRefresh =
    uData.displayName !== safeDisplayName ||
    uData.email !== safeEmail ||
    (safePhoto && uData.photoURL !== safePhoto);

  if (needsProfileRefresh) {
    try {
      await updateDoc(
        userRef,
        stripUndefined({
          email: safeEmail,
          displayName: safeDisplayName,
          photoURL: safePhoto ?? uData.photoURL,
          updatedAt: serverTimestamp(),
        })
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
    }
  }

  return {
    userProfile: {
      uid,
      email: safeEmail,
      displayName: safeDisplayName,
      photoURL: safePhoto ?? (typeof uData.photoURL === 'string' ? uData.photoURL : undefined),
      workspaceId: String(uData.workspaceId ?? workspaceId),
      role: 'admin',
      setupCompleted: Boolean(uData.setupCompleted),
      createdAt: toIsoString(uData.createdAt),
      updatedAt: toIsoString(uData.updatedAt),
    },
    workspace: {
      workspaceId,
      ownerId: uid,
      schoolName: String(wData.schoolName ?? ''),
      academicYear: String(wData.academicYear ?? '2026–2027'),
      schoolAddress:
        typeof wData.schoolAddress === 'string' ? wData.schoolAddress : undefined,
      schoolPhone:
        typeof wData.schoolPhone === 'string' ? wData.schoolPhone : undefined,
      principalName:
        typeof wData.principalName === 'string' ? wData.principalName : undefined,
      logoDataUrl:
        typeof wData.logoDataUrl === 'string' ? wData.logoDataUrl : undefined,
      setupCompleted: Boolean(wData.setupCompleted),
      createdAt: toIsoString(wData.createdAt),
      updatedAt: toIsoString(wData.updatedAt),
    },
  };
}

export async function loadWorkspaceState(
  uid: string,
  workspaceId: string
): Promise<AcademicDatabaseState> {
  const scope = (colName: string, maxItems: number) =>
    query(
      collection(db, 'workspaces', workspaceId, colName),
      where('ownerId', '==', uid),
      where('workspaceId', '==', workspaceId),
      limit(maxItems)
    );

  try {
    const [
      settingsSnap,
      teachersSnap,
      subjectsSnap,
      classesSnap,
      assignmentsSnap,
      timetableSnap,
      activitiesSnap,
    ] = await Promise.all([
      getDoc(doc(db, 'workspaces', workspaceId, 'settings', 'default')),
      getDocs(scope('teachers', 500)),
      getDocs(scope('subjects', 500)),
      getDocs(scope('classes', 200)),
      getDocs(scope('teachingAssignments', 1000)),
      getDoc(doc(db, 'workspaces', workspaceId, 'timetables', 'current')),
      getDocs(scope('activities', 60)),
    ]);

    const defaults = createDefaultSettings();
    let settings: SchoolSettings = defaults;
    if (settingsSnap.exists()) {
      const s = settingsSnap.data();
      settings = {
        schoolName: String(s.schoolName ?? ''),
        academicYear: String(s.academicYear ?? '2026–2027'),
        schoolAddress: typeof s.schoolAddress === 'string' ? s.schoolAddress : undefined,
        schoolPhone: typeof s.schoolPhone === 'string' ? s.schoolPhone : undefined,
        principalName: typeof s.principalName === 'string' ? s.principalName : undefined,
        logoDataUrl: typeof s.logoDataUrl === 'string' ? s.logoDataUrl : undefined,
        workingDays: Array.isArray(s.workingDays) ? s.workingDays : defaults.workingDays,
        periodsPerDay: Number(s.periodsPerDay ?? defaults.periodsPerDay),
        periodDurationMinutes: Number(
          s.periodDurationMinutes ?? defaults.periodDurationMinutes
        ),
        schoolStartTime: String(s.schoolStartTime ?? defaults.schoolStartTime),
        shortBreakAfterPeriod:
          typeof s.shortBreakAfterPeriod === 'number'
            ? s.shortBreakAfterPeriod
            : undefined,
        shortBreakDurationMinutes:
          typeof s.shortBreakDurationMinutes === 'number'
            ? s.shortBreakDurationMinutes
            : undefined,
        lunchBreakAfterPeriod: Number(
          s.lunchBreakAfterPeriod ?? defaults.lunchBreakAfterPeriod
        ),
        lunchDurationMinutes: Number(
          s.lunchDurationMinutes ?? defaults.lunchDurationMinutes
        ),
        maxConsecutivePeriodsPerTeacher: Number(
          s.maxConsecutivePeriodsPerTeacher ?? defaults.maxConsecutivePeriodsPerTeacher
        ),
        updatedAt: toIsoString(s.updatedAt),
      };
    }

    const teachers: Teacher[] = teachersSnap.docs
      .map((d) => {
        const t = d.data();
        return {
          id: String(t.id ?? d.id),
          teacherCode: String(t.teacherCode ?? ''),
          name: String(t.name ?? ''),
          email: typeof t.email === 'string' ? t.email : undefined,
          phone: typeof t.phone === 'string' ? t.phone : undefined,
          department: String(t.department ?? ''),
          qualifications: Array.isArray(t.qualifications) ? t.qualifications : [],
          specializations: Array.isArray(t.specializations) ? t.specializations : [],
          eligibleSubjectIds: Array.isArray(t.eligibleSubjectIds)
            ? t.eligibleSubjectIds
            : [],
          eligibleClassIds: Array.isArray(t.eligibleClassIds) ? t.eligibleClassIds : [],
          maxWeeklyPeriods: Number(t.maxWeeklyPeriods ?? 24),
          unavailableDays: Array.isArray(t.unavailableDays) ? t.unavailableDays : [],
          availabilityOverrides: Array.isArray(t.availabilityOverrides)
            ? t.availabilityOverrides
            : [],
          status: t.status === 'inactive' ? 'inactive' : 'active',
          createdAt: toIsoString(t.createdAt),
          updatedAt: toIsoString(t.updatedAt),
        } as Teacher;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    const subjects: Subject[] = subjectsSnap.docs
      .map((d) => {
        const s = d.data();
        return {
          id: String(s.id ?? d.id),
          code: String(s.code ?? ''),
          name: String(s.name ?? ''),
          department: s.department,
          defaultWeeklyPeriods: Number(s.defaultWeeklyPeriods ?? 4),
          requiresLab: Boolean(s.requiresLab),
          applicableClassIds: Array.isArray(s.applicableClassIds)
            ? s.applicableClassIds
            : undefined,
          description: typeof s.description === 'string' ? s.description : undefined,
          status: s.status === 'inactive' ? 'inactive' : 'active',
          createdAt: toIsoString(s.createdAt),
          updatedAt: toIsoString(s.updatedAt),
        } as Subject;
      })
      .sort((a, b) => a.name.localeCompare(b.name));

    const classes: SchoolClass[] = classesSnap.docs
      .map((d) => {
        const c = d.data();
        return {
          id: String(c.id ?? d.id),
          name: String(c.name ?? ''),
          numericLevel: Number(c.numericLevel ?? 1),
          academicTrack:
            typeof c.academicTrack === 'string' ? c.academicTrack : undefined,
          sections: Array.isArray(c.sections) ? c.sections : [],
          createdAt: toIsoString(c.createdAt),
          updatedAt: toIsoString(c.updatedAt),
        } as SchoolClass;
      })
      .sort((a, b) => a.numericLevel - b.numericLevel || a.name.localeCompare(b.name));

    const assignments: TeachingAssignment[] = assignmentsSnap.docs
      .map((d) => {
        const a = d.data();
        return {
          id: String(a.id ?? d.id),
          classId: String(a.classId ?? ''),
          sectionId: String(a.sectionId ?? ''),
          subjectId: String(a.subjectId ?? ''),
          teacherId: String(a.teacherId ?? ''),
          requiredWeeklyPeriods: Number(a.requiredWeeklyPeriods ?? 4),
          notes: typeof a.notes === 'string' ? a.notes : undefined,
          createdAt: toIsoString(a.createdAt),
          updatedAt: toIsoString(a.updatedAt),
        } as TeachingAssignment;
      })
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    let generatedTimetable: GeneratedTimetableRecord | null = null;
    if (timetableSnap.exists()) {
      const tt = timetableSnap.data();
      generatedTimetable = {
        id: String(tt.id ?? 'current'),
        academicYear: String(tt.academicYear ?? settings.academicYear),
        weekId: typeof tt.weekId === 'string' ? tt.weekId : undefined,
        weekLabel: typeof tt.weekLabel === 'string' ? tt.weekLabel : undefined,
        generatedAt: toIsoString(tt.generatedAt),
        status: tt.status === 'published' ? 'published' : 'draft',
        workingDays: Array.isArray(tt.workingDays) ? tt.workingDays : [],
        periodsPerDay: Number(tt.periodsPerDay ?? settings.periodsPerDay),
        selectedSectionKeys: Array.isArray(tt.selectedSectionKeys)
          ? tt.selectedSectionKeys
          : [],
        slots: Array.isArray(tt.slots) ? tt.slots : [],
        metrics: tt.metrics,
        verification: tt.verification,
        warnings: Array.isArray(tt.warnings) ? tt.warnings : [],
      };
    }

    const activities: ActivityLog[] = activitiesSnap.docs
      .map((d) => {
        const act = d.data();
        return {
          id: String(act.id ?? d.id),
          action: act.action,
          entityType: act.entityType,
          entityName: String(act.entityName ?? ''),
          summary: String(act.summary ?? ''),
          timestamp: toIsoString(act.timestamp),
        } as ActivityLog;
      })
      .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
      .slice(0, 60);

    return {
      teachers,
      subjects,
      classes,
      assignments,
      activities,
      settings,
      generatedTimetable,
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.LIST, `workspaces/${workspaceId}`);
  }
}

export async function saveSettingsDoc(
  uid: string,
  workspaceId: string,
  settings: Omit<SchoolSettings, 'updatedAt'>
): Promise<void> {
  const settingsRef = doc(db, 'workspaces', workspaceId, 'settings', 'default');
  const wsRef = doc(db, 'workspaces', workspaceId);
  try {
    const batch = writeBatch(db);
    batch.set(settingsRef, buildSettingsPayload(uid, workspaceId, settings));

    const wsUpdate: Record<string, unknown> = {
      schoolName: (settings.schoolName ?? '').trim().slice(0, 160),
      academicYear: (settings.academicYear ?? '2026–2027').trim().slice(0, 40),
      updatedAt: serverTimestamp(),
    };
    if (settings.schoolAddress?.trim()) {
      wsUpdate.schoolAddress = settings.schoolAddress.trim().slice(0, 300);
    }
    if (settings.schoolPhone?.trim()) {
      wsUpdate.schoolPhone = settings.schoolPhone.trim().slice(0, 40);
    }
    if (settings.principalName?.trim()) {
      wsUpdate.principalName = settings.principalName.trim().slice(0, 120);
    }
    if (settings.logoDataUrl && settings.logoDataUrl.length <= 150000) {
      wsUpdate.logoDataUrl = settings.logoDataUrl;
    }

    batch.update(wsRef, wsUpdate);
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `workspaces/${workspaceId}/settings/default`);
  }
}

export async function completeSetupWizardDocs(
  uid: string,
  workspaceId: string,
  settings: Omit<SchoolSettings, 'updatedAt'>
): Promise<void> {
  const settingsRef = doc(db, 'workspaces', workspaceId, 'settings', 'default');
  const wsRef = doc(db, 'workspaces', workspaceId);
  const userRef = doc(db, 'users', uid);

  try {
    const batch = writeBatch(db);
    batch.set(settingsRef, buildSettingsPayload(uid, workspaceId, settings));

    const wsUpdate: Record<string, unknown> = {
      schoolName: (settings.schoolName ?? '').trim().slice(0, 160),
      academicYear: (settings.academicYear ?? '2026–2027').trim().slice(0, 40),
      setupCompleted: true,
      updatedAt: serverTimestamp(),
    };
    if (settings.schoolAddress?.trim()) {
      wsUpdate.schoolAddress = settings.schoolAddress.trim().slice(0, 300);
    }
    if (settings.schoolPhone?.trim()) {
      wsUpdate.schoolPhone = settings.schoolPhone.trim().slice(0, 40);
    }
    if (settings.principalName?.trim()) {
      wsUpdate.principalName = settings.principalName.trim().slice(0, 120);
    }
    if (settings.logoDataUrl && settings.logoDataUrl.length <= 150000) {
      wsUpdate.logoDataUrl = settings.logoDataUrl;
    }

    batch.update(wsRef, wsUpdate);
    batch.update(userRef, {
      setupCompleted: true,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.WRITE, `users/${uid}`);
  }
}

export async function reopenSetupWizardDocs(
  uid: string,
  workspaceId: string
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', uid), {
      setupCompleted: false,
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'workspaces', workspaceId), {
      setupCompleted: false,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `users/${uid}`);
  }
}

export async function createTeacherDoc(
  uid: string,
  workspaceId: string,
  teacher: Teacher
): Promise<void> {
  try {
    await setDoc(
      doc(db, 'workspaces', workspaceId, 'teachers', teacher.id),
      buildTeacherPayload(uid, workspaceId, teacher, true)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `workspaces/${workspaceId}/teachers/${teacher.id}`);
  }
}

export async function updateTeacherDoc(
  uid: string,
  workspaceId: string,
  teacher: Teacher
): Promise<void> {
  try {
    const payload = buildTeacherPayload(uid, workspaceId, teacher, false);
    delete payload.id;
    delete payload.ownerId;
    delete payload.workspaceId;
    await updateDoc(doc(db, 'workspaces', workspaceId, 'teachers', teacher.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspaceId}/teachers/${teacher.id}`);
  }
}

export async function deleteTeacherDoc(
  uid: string,
  workspaceId: string,
  teacherId: string,
  affectedClasses: SchoolClass[],
  removedAssignmentIds: string[]
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'workspaces', workspaceId, 'teachers', teacherId));
    for (const cls of affectedClasses) {
      const payload = buildClassPayload(uid, workspaceId, cls, false);
      delete payload.id;
      delete payload.ownerId;
      delete payload.workspaceId;
      batch.update(doc(db, 'workspaces', workspaceId, 'classes', cls.id), payload);
    }
    for (const aid of removedAssignmentIds) {
      batch.delete(doc(db, 'workspaces', workspaceId, 'teachingAssignments', aid));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}/teachers/${teacherId}`);
  }
}

export async function createSubjectDoc(
  uid: string,
  workspaceId: string,
  subject: Subject
): Promise<void> {
  try {
    await setDoc(
      doc(db, 'workspaces', workspaceId, 'subjects', subject.id),
      buildSubjectPayload(uid, workspaceId, subject, true)
    );
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `workspaces/${workspaceId}/subjects/${subject.id}`);
  }
}

export async function updateSubjectDoc(
  uid: string,
  workspaceId: string,
  subject: Subject
): Promise<void> {
  try {
    const payload = buildSubjectPayload(uid, workspaceId, subject, false);
    delete payload.id;
    delete payload.ownerId;
    delete payload.workspaceId;
    await updateDoc(doc(db, 'workspaces', workspaceId, 'subjects', subject.id), payload);
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspaceId}/subjects/${subject.id}`);
  }
}

export async function deleteSubjectDoc(
  uid: string,
  workspaceId: string,
  subjectId: string,
  affectedTeachers: Teacher[],
  removedAssignmentIds: string[]
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'workspaces', workspaceId, 'subjects', subjectId));
    for (const t of affectedTeachers) {
      const payload = buildTeacherPayload(uid, workspaceId, t, false);
      delete payload.id;
      delete payload.ownerId;
      delete payload.workspaceId;
      batch.update(doc(db, 'workspaces', workspaceId, 'teachers', t.id), payload);
    }
    for (const aid of removedAssignmentIds) {
      batch.delete(doc(db, 'workspaces', workspaceId, 'teachingAssignments', aid));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}/subjects/${subjectId}`);
  }
}

export async function createClassDoc(
  uid: string,
  workspaceId: string,
  schoolClass: SchoolClass
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'workspaces', workspaceId, 'classes', schoolClass.id),
      buildClassPayload(uid, workspaceId, schoolClass, true)
    );
    for (const sec of schoolClass.sections) {
      batch.set(
        doc(db, 'workspaces', workspaceId, 'sections', sec.id),
        buildSectionDocPayload(uid, workspaceId, schoolClass.id, sec)
      );
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.CREATE, `workspaces/${workspaceId}/classes/${schoolClass.id}`);
  }
}

export async function updateClassDoc(
  uid: string,
  workspaceId: string,
  schoolClass: SchoolClass,
  removedSectionIds: string[] = []
): Promise<void> {
  try {
    const batch = writeBatch(db);
    const payload = buildClassPayload(uid, workspaceId, schoolClass, false);
    delete payload.id;
    delete payload.ownerId;
    delete payload.workspaceId;
    batch.update(doc(db, 'workspaces', workspaceId, 'classes', schoolClass.id), payload);
    for (const sec of schoolClass.sections) {
      batch.set(
        doc(db, 'workspaces', workspaceId, 'sections', sec.id),
        buildSectionDocPayload(uid, workspaceId, schoolClass.id, sec)
      );
    }
    for (const sid of removedSectionIds) {
      batch.delete(doc(db, 'workspaces', workspaceId, 'sections', sid));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.UPDATE, `workspaces/${workspaceId}/classes/${schoolClass.id}`);
  }
}

export async function deleteClassDoc(
  uid: string,
  workspaceId: string,
  classId: string,
  sectionIds: string[],
  affectedTeachers: Teacher[],
  removedAssignmentIds: string[]
): Promise<void> {
  try {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'workspaces', workspaceId, 'classes', classId));
    for (const sid of sectionIds) {
      batch.delete(doc(db, 'workspaces', workspaceId, 'sections', sid));
    }
    for (const t of affectedTeachers) {
      const payload = buildTeacherPayload(uid, workspaceId, t, false);
      delete payload.id;
      delete payload.ownerId;
      delete payload.workspaceId;
      batch.update(doc(db, 'workspaces', workspaceId, 'teachers', t.id), payload);
    }
    for (const aid of removedAssignmentIds) {
      batch.delete(doc(db, 'workspaces', workspaceId, 'teachingAssignments', aid));
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}/classes/${classId}`);
  }
}

export async function createAssignmentDoc(
  uid: string,
  workspaceId: string,
  assignment: TeachingAssignment
): Promise<void> {
  try {
    await setDoc(
      doc(db, 'workspaces', workspaceId, 'teachingAssignments', assignment.id),
      buildAssignmentPayload(uid, workspaceId, assignment, true)
    );
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `workspaces/${workspaceId}/teachingAssignments/${assignment.id}`
    );
  }
}

export async function createAssignmentsBatchDocs(
  uid: string,
  workspaceId: string,
  assignments: TeachingAssignment[]
): Promise<void> {
  if (assignments.length === 0) return;
  try {
    const batch = writeBatch(db);
    for (const a of assignments) {
      batch.set(
        doc(db, 'workspaces', workspaceId, 'teachingAssignments', a.id),
        buildAssignmentPayload(uid, workspaceId, a, true)
      );
    }
    await batch.commit();
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `workspaces/${workspaceId}/teachingAssignments`
    );
  }
}

export async function updateAssignmentDoc(
  uid: string,
  workspaceId: string,
  assignment: TeachingAssignment
): Promise<void> {
  try {
    const payload = buildAssignmentPayload(uid, workspaceId, assignment, false);
    delete payload.id;
    delete payload.ownerId;
    delete payload.workspaceId;
    await updateDoc(
      doc(db, 'workspaces', workspaceId, 'teachingAssignments', assignment.id),
      payload
    );
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.UPDATE,
      `workspaces/${workspaceId}/teachingAssignments/${assignment.id}`
    );
  }
}

export async function deleteAssignmentDoc(
  workspaceId: string,
  assignmentId: string
): Promise<void> {
  try {
    await deleteDoc(
      doc(db, 'workspaces', workspaceId, 'teachingAssignments', assignmentId)
    );
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `workspaces/${workspaceId}/teachingAssignments/${assignmentId}`
    );
  }
}

export async function saveTimetableDoc(
  uid: string,
  workspaceId: string,
  record: GeneratedTimetableRecord
): Promise<void> {
  try {
    const payload = stripUndefined({
      id: 'current',
      ownerId: uid,
      workspaceId,
      academicYear: record.academicYear.slice(0, 40),
      weekId: record.weekId?.slice(0, 40),
      weekLabel: record.weekLabel?.slice(0, 120),
      generatedAt: record.generatedAt,
      status: record.status,
      workingDays: record.workingDays,
      periodsPerDay: record.periodsPerDay,
      selectedSectionKeys: record.selectedSectionKeys.slice(0, 120),
      slots: record.slots.slice(0, 1500),
      metrics: record.metrics,
      verification: record.verification,
      warnings: record.warnings.slice(0, 200),
      updatedAt: serverTimestamp(),
    });
    await setDoc(doc(db, 'workspaces', workspaceId, 'timetables', 'current'), payload);
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.WRITE,
      `workspaces/${workspaceId}/timetables/current`
    );
  }
}

export async function deleteTimetableDoc(workspaceId: string): Promise<void> {
  try {
    await deleteDoc(doc(db, 'workspaces', workspaceId, 'timetables', 'current'));
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `workspaces/${workspaceId}/timetables/current`
    );
  }
}

export async function addActivityDoc(
  uid: string,
  workspaceId: string,
  entry: ActivityLog
): Promise<void> {
  try {
    await setDoc(doc(db, 'workspaces', workspaceId, 'activities', entry.id), {
      id: entry.id,
      ownerId: uid,
      workspaceId,
      action: entry.action,
      entityType: entry.entityType,
      entityName: entry.entityName.slice(0, 160),
      summary: entry.summary.slice(0, 400),
      timestamp: entry.timestamp,
    });
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `workspaces/${workspaceId}/activities/${entry.id}`
    );
  }
}

export async function loadAssistantMessages(
  uid: string,
  workspaceId: string
): Promise<AssistantMessage[]> {
  try {
    const q = query(
      collection(db, 'workspaces', workspaceId, 'assistantMessages'),
      where('ownerId', '==', uid),
      where('workspaceId', '==', workspaceId),
      limit(100)
    );
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const m = d.data();
        return {
          id: String(m.id ?? d.id),
          role: m.role,
          content: String(m.content ?? ''),
          timestamp: toIsoString(m.timestamp),
          model: typeof m.model === 'string' ? m.model : undefined,
          relatedSection: m.relatedSection,
          relatedLabel: typeof m.relatedLabel === 'string' ? m.relatedLabel : undefined,
        } as AssistantMessage;
      })
      .sort((a, b) => a.timestamp.localeCompare(b.timestamp));
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.LIST,
      `workspaces/${workspaceId}/assistantMessages`
    );
  }
}

export async function saveAssistantMessageDoc(
  uid: string,
  workspaceId: string,
  message: AssistantMessage
): Promise<void> {
  try {
    const payload = stripUndefined({
      id: message.id,
      ownerId: uid,
      workspaceId,
      role: message.role,
      content: message.content.slice(0, 12000),
      timestamp: message.timestamp,
      model: message.model?.slice(0, 80),
      relatedSection: message.relatedSection?.slice(0, 40),
      relatedLabel: message.relatedLabel?.slice(0, 120),
    });
    await setDoc(
      doc(db, 'workspaces', workspaceId, 'assistantMessages', message.id),
      payload
    );
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.CREATE,
      `workspaces/${workspaceId}/assistantMessages/${message.id}`
    );
  }
}

export async function clearAssistantMessagesDocs(
  uid: string,
  workspaceId: string
): Promise<void> {
  try {
    const q = query(
      collection(db, 'workspaces', workspaceId, 'assistantMessages'),
      where('ownerId', '==', uid),
      where('workspaceId', '==', workspaceId),
      limit(200)
    );
    const snap = await getDocs(q);
    if (snap.empty) return;
    const batch = writeBatch(db);
    snap.docs.forEach((d) => batch.delete(d.ref));
    await batch.commit();
  } catch (err) {
    handleFirestoreError(
      err,
      OperationType.DELETE,
      `workspaces/${workspaceId}/assistantMessages`
    );
  }
}

export async function clearWorkspaceRecordsDocs(
  uid: string,
  workspaceId: string,
  preservedSettings: SchoolSettings
): Promise<AcademicDatabaseState> {
  const collectionsToClear = [
    'teachers',
    'subjects',
    'classes',
    'sections',
    'teachingAssignments',
    'timetables',
    'activities',
    'assistantMessages',
  ];

  try {
    for (const colName of collectionsToClear) {
      const q = query(
        collection(db, 'workspaces', workspaceId, colName),
        where('ownerId', '==', uid),
        where('workspaceId', '==', workspaceId),
        limit(400)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        const batch = writeBatch(db);
        snap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    }

    const log: ActivityLog = {
      id: `act-${Date.now().toString(36)}`,
      action: 'reset',
      entityType: 'system',
      entityName: 'School Workspace',
      summary: 'Cleared all workspace records while preserving schedule settings.',
      timestamp: new Date().toISOString(),
    };
    await addActivityDoc(uid, workspaceId, log);

    return {
      ...createEmptyAcademicState(preservedSettings),
      activities: [log],
    };
  } catch (err) {
    handleFirestoreError(err, OperationType.DELETE, `workspaces/${workspaceId}`);
  }
}
