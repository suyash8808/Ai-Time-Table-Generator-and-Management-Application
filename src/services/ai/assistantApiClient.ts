import type {
  AssistantChatRequest,
  AssistantChatResponse,
  AssistantStatusResponse,
  AssistantWorkspaceContext,
} from '@/src/types';
import type { AcademicStore } from '@/src/hooks/useAcademicStore';
import { auth } from '@/src/services/database/firebase';

export const ASSISTANT_API_ROUTES = {
  status: '/api/assistant/status',
  chat: '/api/assistant/chat',
} as const;

export class AssistantApiError extends Error {
  status: number;
  httpStatus?: number;
  code?: string;
  category?: string;
  model?: string;

  constructor(
    message: string,
    status: number,
    options?: { code?: string; category?: string; httpStatus?: number; model?: string }
  ) {
    super(message);
    this.name = 'AssistantApiError';
    this.status = status;
    this.httpStatus = options?.httpStatus ?? status;
    this.code = options?.code;
    this.category = options?.category;
    this.model = options?.model;
  }
}

export async function fetchAssistantStatus(
  signal?: AbortSignal
): Promise<AssistantStatusResponse> {
  const response = await fetch(ASSISTANT_API_ROUTES.status, {
    method: 'GET',
    headers: { Accept: 'application/json' },
    signal,
  });

  if (!response.ok) {
    throw new AssistantApiError(
      'Unable to reach the assistant backend service.',
      response.status,
      { category: 'Network or timeout error' }
    );
  }

  return (await response.json()) as AssistantStatusResponse;
}

export async function sendAssistantChat(
  payload: AssistantChatRequest,
  signal?: AbortSignal
): Promise<AssistantChatResponse> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new AssistantApiError(
      'Please sign in with your Google account to use the AI Assistant.',
      401,
      { code: 'UNAUTHENTICATED', category: 'Permission denied' }
    );
  }
  const idToken = await currentUser.getIdToken();

  let response: Response;
  try {
    response = await fetch(ASSISTANT_API_ROUTES.chat, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({
        ...payload,
        workspaceOwnerId: payload.workspaceOwnerId ?? currentUser.uid,
      }),
      signal,
    });
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new AssistantApiError(
      'Could not reach the backend server due to a network or timeout error.',
      0,
      { code: 'NETWORK_ERROR', category: 'Network or timeout error' }
    );
  }

  let data: Partial<AssistantChatResponse> & {
    error?: string;
    code?: string;
    category?: string;
    httpStatus?: number;
  } = {};
  try {
    data = await response.json();
  } catch {
    // non-JSON response fallback handled below
  }

  if (!response.ok) {
    throw new AssistantApiError(
      data.error || `Request failed with status ${response.status}.`,
      response.status,
      {
        code: data.code,
        category: data.category,
        httpStatus: data.httpStatus ?? response.status,
        model: data.model,
      }
    );
  }

  if (!data.reply || typeof data.reply !== 'string' || !data.reply.trim()) {
    throw new AssistantApiError(
      'The server returned an empty or unexpected response format.',
      500,
      { code: 'INVALID_RESPONSE', category: 'Server configuration error' }
    );
  }

  return {
    reply: data.reply,
    model: data.model || 'gemini-3.5-flash-lite',
  };
}

/**
 * Builds a concise, human-readable snapshot of the live school workspace
 * so the server-side Gemini assistant can answer accurately from real data.
 */
export function buildAssistantWorkspaceContext(
  store: AcademicStore
): AssistantWorkspaceContext {
  const { state, metrics, workloadByTeacherId } = store;
  const { teachers, subjects, classes, assignments, settings } = state;

  const subjectById = new Map(subjects.map((s) => [s.id, s]));
  const classById = new Map(classes.map((c) => [c.id, c]));
  const teacherById = new Map(teachers.map((t) => [t.id, t]));
  const weeklySectionCapacity = settings.workingDays.length * settings.periodsPerDay;

  const assignedBySectionKey = new Map<string, number>();
  for (const assignment of assignments) {
    const key = `${assignment.classId}:${assignment.sectionId}`;
    assignedBySectionKey.set(
      key,
      (assignedBySectionKey.get(key) ?? 0) + assignment.requiredWeeklyPeriods
    );
  }

  return {
    schoolName: settings.schoolName,
    academicYear: settings.academicYear,
    workingDays: settings.workingDays,
    periodsPerDay: settings.periodsPerDay,
    periodDurationMinutes: settings.periodDurationMinutes,
    schoolStartTime: settings.schoolStartTime,
    shortBreakAfterPeriod: settings.shortBreakAfterPeriod,
    shortBreakDurationMinutes: settings.shortBreakDurationMinutes,
    lunchBreakAfterPeriod: settings.lunchBreakAfterPeriod,
    lunchDurationMinutes: settings.lunchDurationMinutes,
    maxConsecutivePeriodsPerTeacher: settings.maxConsecutivePeriodsPerTeacher,
    totals: {
      teachers: metrics.totalTeachers,
      activeTeachers: metrics.activeTeachers,
      subjects: metrics.totalSubjects,
      classes: metrics.totalClasses,
      sections: metrics.totalSections,
      assignments: metrics.totalAssignments,
      totalAssignedPeriods: metrics.totalAssignedPeriods,
      errorConflicts: metrics.errorConflictCount,
      warningConflicts: metrics.conflicts.filter((c) => c.severity === 'warning').length,
      readinessPassed: metrics.passedReadinessCount,
      readinessTotal: metrics.readinessItems.length,
    },
    teachers: teachers.map((teacher) => {
      const workload = workloadByTeacherId.get(teacher.id);
      return {
        name: teacher.name,
        teacherCode: teacher.teacherCode,
        department: teacher.department,
        status: teacher.status,
        assignedPeriods: workload?.assignedPeriods ?? 0,
        maxWeeklyPeriods: teacher.maxWeeklyPeriods,
        utilizationPercent: workload?.utilizationPercent ?? 0,
        workloadStatus: workload?.status ?? 'idle',
        eligibleSubjects: teacher.eligibleSubjectIds
          .map((id) => subjectById.get(id)?.name)
          .filter((name): name is string => Boolean(name)),
        eligibleClasses: teacher.eligibleClassIds
          .map((id) => classById.get(id)?.name)
          .filter((name): name is string => Boolean(name)),
        unavailableDays: teacher.unavailableDays,
      };
    }),
    subjects: subjects.map((subject) => ({
      name: subject.name,
      code: subject.code,
      department: subject.department,
      defaultWeeklyPeriods: subject.defaultWeeklyPeriods,
      requiresLab: subject.requiresLab,
      status: subject.status,
    })),
    classes: classes.map((schoolClass) => ({
      name: schoolClass.name,
      academicTrack: schoolClass.academicTrack,
      sections: schoolClass.sections.map((section) => ({
        name: section.name,
        roomNumber: section.roomNumber,
        capacity: section.capacity,
        assignedPeriods:
          assignedBySectionKey.get(`${schoolClass.id}:${section.id}`) ?? 0,
        weeklyCapacity: weeklySectionCapacity,
        classTeacherName: section.classTeacherId
          ? teacherById.get(section.classTeacherId)?.name
          : undefined,
      })),
    })),
    assignments: assignments.map((assignment) => {
      const schoolClass = classById.get(assignment.classId);
      const section = schoolClass?.sections.find((s) => s.id === assignment.sectionId);
      const subject = subjectById.get(assignment.subjectId);
      const teacher = teacherById.get(assignment.teacherId);
      return {
        className: schoolClass?.name ?? 'Unknown Class',
        sectionName: section?.name ?? '?',
        subjectName: subject?.name ?? 'Unknown Subject',
        subjectCode: subject?.code ?? '-',
        teacherName: teacher?.name ?? 'Unassigned Teacher',
        requiredWeeklyPeriods: assignment.requiredWeeklyPeriods,
      };
    }),
    conflicts: metrics.conflicts.map((conflict) => ({
      severity: conflict.severity,
      category: conflict.category,
      title: conflict.title,
      detail: conflict.detail,
    })),
  };
}
