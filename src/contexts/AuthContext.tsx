import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import type { UserProfile, WorkspaceRecord } from '@/src/types';
import {
  auth,
  googleProvider,
  testFirestoreConnection,
} from '@/src/services/database/firebase';
import {
  ensureUserAndWorkspace,
  reopenSetupWizardDocs,
} from '@/src/services/storage/firestoreRepository';

interface AuthContextValue {
  authReady: boolean;
  loadingProfile: boolean;
  firebaseUser: User | null;
  userProfile: UserProfile | null;
  workspace: WorkspaceRecord | null;
  authError: string | null;
  isSigningIn: boolean;
  firestoreConnected: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
  markSetupCompleted: (schoolName: string, academicYear: string) => void;
  reopenSetupWizard: () => Promise<void>;
  syncWorkspaceMeta: (updates: Partial<Pick<WorkspaceRecord, 'schoolName' | 'academicYear' | 'schoolAddress' | 'schoolPhone' | 'principalName' | 'logoDataUrl'>>) => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function formatAuthError(error: unknown): string {
  const code =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code)
      : '';

  if (code === 'auth/popup-closed-by-user') {
    return 'Google sign-in popup was closed before finishing. Please try again.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Your browser blocked the Google sign-in popup. Allow popups for this site and try again.';
  }
  if (code === 'auth/cancelled-popup-request') {
    return 'Sign-in request was cancelled. Please click Continue with Google again.';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'This domain is not yet authorized in Firebase Authentication settings.';
  }
  if (code === 'auth/network-request-failed') {
    return 'Network error while reaching Google authentication. Check your connection and retry.';
  }
  if (error instanceof Error && error.message.trim().length > 0) {
    return error.message;
  }
  return 'Unable to sign in with Google right now. Please try again.';
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [workspace, setWorkspace] = useState<WorkspaceRecord | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [firestoreConnected, setFirestoreConnected] = useState(true);

  useEffect(() => {
    void testFirestoreConnection().then((ok) => setFirestoreConnected(ok));
  }, []);

  useEffect(() => {
    let active = true;
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      if (!active) return;

      if (!user) {
        setFirebaseUser(null);
        setUserProfile(null);
        setWorkspace(null);
        setLoadingProfile(false);
        setAuthReady(true);
        return;
      }

      setFirebaseUser(user);
      setLoadingProfile(true);
      setAuthError(null);

      try {
        const result = await ensureUserAndWorkspace(user);
        if (!active) return;
        setUserProfile(result.userProfile);
        setWorkspace(result.workspace);
      } catch (error) {
        if (!active) return;
        setAuthError(
          error instanceof Error
            ? `Signed in, but could not initialize your workspace: ${error.message}`
            : 'Signed in, but could not initialize your workspace.'
        );
      } finally {
        if (active) {
          setLoadingProfile(false);
          setAuthReady(true);
        }
      }
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    setIsSigningIn(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      setAuthError(formatAuthError(error));
    } finally {
      setIsSigningIn(false);
    }
  }, []);

  const signOutUser = useCallback(async () => {
    setAuthError(null);
    try {
      await signOut(auth);
      setUserProfile(null);
      setWorkspace(null);
      setFirebaseUser(null);
    } catch (error) {
      setAuthError(formatAuthError(error));
    }
  }, []);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const markSetupCompleted = useCallback((schoolName: string, academicYear: string) => {
    setUserProfile((prev) => (prev ? { ...prev, setupCompleted: true } : prev));
    setWorkspace((prev) =>
      prev
        ? {
            ...prev,
            schoolName,
            academicYear,
            setupCompleted: true,
          }
        : prev
    );
  }, []);

  const reopenSetupWizard = useCallback(async () => {
    if (!firebaseUser || !workspace) return;
    await reopenSetupWizardDocs(firebaseUser.uid, workspace.workspaceId);
    setUserProfile((prev) => (prev ? { ...prev, setupCompleted: false } : prev));
    setWorkspace((prev) => (prev ? { ...prev, setupCompleted: false } : prev));
  }, [firebaseUser, workspace]);

  const syncWorkspaceMeta = useCallback(
    (
      updates: Partial<
        Pick<
          WorkspaceRecord,
          | 'schoolName'
          | 'academicYear'
          | 'schoolAddress'
          | 'schoolPhone'
          | 'principalName'
          | 'logoDataUrl'
        >
      >
    ) => {
      setWorkspace((prev) => (prev ? { ...prev, ...updates } : prev));
    },
    []
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      authReady,
      loadingProfile,
      firebaseUser,
      userProfile,
      workspace,
      authError,
      isSigningIn,
      firestoreConnected,
      signInWithGoogle,
      signOutUser,
      clearAuthError,
      markSetupCompleted,
      reopenSetupWizard,
      syncWorkspaceMeta,
    }),
    [
      authReady,
      loadingProfile,
      firebaseUser,
      userProfile,
      workspace,
      authError,
      isSigningIn,
      firestoreConnected,
      signInWithGoogle,
      signOutUser,
      clearAuthError,
      markSetupCompleted,
      reopenSetupWizard,
      syncWorkspaceMeta,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside <AuthProvider>.');
  }
  return ctx;
}
