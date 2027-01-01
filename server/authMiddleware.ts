import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId?: string;
}

function loadFirebaseProjectId(): string {
  const configPath = path.resolve(__dirname, '..', 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf-8');
  const parsed = JSON.parse(raw) as FirebaseAppletConfig;
  if (!parsed.projectId) {
    throw new Error('Missing projectId in firebase-applet-config.json');
  }
  return parsed.projectId;
}

function getFirebaseAdminAuth() {
  const projectId = loadFirebaseProjectId();
  const app = getApps().length > 0 ? getApp() : initializeApp({ projectId });
  return getAuth(app);
}

export interface AuthenticatedRequest extends Request {
  firebaseUser?: DecodedIdToken;
}

/**
 * Verifies Firebase ID token from Authorization: Bearer <token>.
 * Uses verifyIdToken(token) without checkRevoked so no elevated IAM is required.
 */
export async function requireFirebaseAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({
      code: 'UNAUTHENTICATED',
      error: 'Authentication required. Please sign in with your Google account.',
    });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({
      code: 'UNAUTHENTICATED',
      error: 'Missing authentication token.',
    });
    return;
  }

  try {
    const decoded = await getFirebaseAdminAuth().verifyIdToken(token);
    if (decoded.email_verified === false) {
      res.status(403).json({
        code: 'EMAIL_NOT_VERIFIED',
        error: 'A verified Google account is required to access this workspace.',
      });
      return;
    }

    const body = req.body as { workspaceOwnerId?: unknown } | undefined;
    if (
      body &&
      typeof body.workspaceOwnerId === 'string' &&
      body.workspaceOwnerId.trim().length > 0 &&
      body.workspaceOwnerId !== decoded.uid
    ) {
      res.status(403).json({
        code: 'FORBIDDEN_WORKSPACE',
        error: 'You do not have permission to access another administrator’s workspace.',
      });
      return;
    }

    req.firebaseUser = decoded;
    next();
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Invalid token';
    console.warn(`[auth] Token verification rejected: ${message}`);
    res.status(401).json({
      code: 'INVALID_TOKEN',
      error: 'Your session has expired or is invalid. Please sign in again.',
    });
  }
}
