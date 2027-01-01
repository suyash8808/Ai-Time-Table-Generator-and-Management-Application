import type {
  TimetableSolveRequest,
  TimetableSolveResponse,
  TimetableValidateResponse,
} from '@/src/types';
import { auth } from '@/src/services/database/firebase';

export const TIMETABLE_API_ROUTES = {
  validate: '/api/timetable/validate',
  generate: '/api/timetable/generate',
} as const;

export class TimetableApiError extends Error {
  status: number;
  response?: TimetableSolveResponse;

  constructor(message: string, status: number, response?: TimetableSolveResponse) {
    super(message);
    this.name = 'TimetableApiError';
    this.status = status;
    this.response = response;
  }
}

async function getAuthHeaders(): Promise<{ headers: HeadersInit; uid: string }> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new TimetableApiError(
      'Please sign in with your Google account to run the timetable engine.',
      401
    );
  }
  const idToken = await currentUser.getIdToken();
  return {
    headers: {
      'Content-Type': 'application/json',
      Accept: 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    uid: currentUser.uid,
  };
}

export async function validateTimetableRemote(
  payload: TimetableSolveRequest,
  signal?: AbortSignal
): Promise<TimetableValidateResponse> {
  const { headers, uid } = await getAuthHeaders();
  const response = await fetch(TIMETABLE_API_ROUTES.validate, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      ...payload,
      workspaceOwnerId: payload.workspaceOwnerId ?? uid,
    }),
    signal,
  });

  const data = (await response.json().catch(() => null)) as
    | TimetableValidateResponse
    | { error?: string }
    | null;

  if (!response.ok || !data || !('feasible' in data)) {
    const message =
      data && 'error' in data && data.error
        ? data.error
        : `Timetable validation failed with status ${response.status}.`;
    throw new TimetableApiError(message, response.status);
  }

  return data;
}

export async function generateTimetableRemote(
  payload: TimetableSolveRequest,
  signal?: AbortSignal
): Promise<TimetableSolveResponse> {
  const { headers, uid } = await getAuthHeaders();
  const response = await fetch(TIMETABLE_API_ROUTES.generate, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      ...payload,
      workspaceOwnerId: payload.workspaceOwnerId ?? uid,
    }),
    signal,
  });

  const data = (await response.json().catch(() => null)) as
    | TimetableSolveResponse
    | { error?: string; message?: string }
    | null;

  if (data && 'status' in data && (data.status === 'ok' || data.status === 'infeasible')) {
    return data;
  }

  const message =
    (data && 'message' in data && data.message) ||
    (data && 'error' in data && data.error) ||
    `Timetable generation failed with status ${response.status}.`;
  throw new TimetableApiError(message, response.status);
}
