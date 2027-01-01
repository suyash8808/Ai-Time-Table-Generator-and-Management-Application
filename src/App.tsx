import React, { useState } from 'react';
import { AlertTriangle, CalendarClock, Loader2, RefreshCw } from 'lucide-react';
import { NavigationSection } from '@/src/types';
import { AuthProvider, useAuth } from '@/src/contexts/AuthContext';
import { useAcademicStore } from '@/src/hooks/useAcademicStore';
import { AppLayout } from '@/src/layouts/AppLayout';
import { ToastContainer } from '@/src/components/ui/ToastContainer';
import { LoginPage } from '@/src/pages/LoginPage';
import { SetupWizard } from '@/src/components/onboarding/SetupWizard';
import { DashboardPage } from '@/src/pages/DashboardPage';
import { TeachersPage } from '@/src/pages/TeachersPage';
import { ClassesPage } from '@/src/pages/ClassesPage';
import { SubjectsPage } from '@/src/pages/SubjectsPage';
import { AssignmentsPage } from '@/src/pages/AssignmentsPage';
import { AssistantPage } from '@/src/pages/AssistantPage';
import { TimetablePage } from '@/src/pages/TimetablePage';
import { ReportsPage } from '@/src/pages/ReportsPage';
import { SettingsPage } from '@/src/pages/SettingsPage';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error.message || 'An unexpected application error occurred.',
    };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#f4f6fb] flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white rounded-2xl border border-slate-200 p-6 space-y-4 text-center shadow-sm">
            <AlertTriangle className="h-8 w-8 text-amber-600 mx-auto" />
            <h1 className="text-lg font-bold text-slate-900">Something went wrong</h1>
            <p className="text-xs text-slate-600 leading-relaxed break-words">
              {this.state.message}
            </p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 h-10 px-4 rounded-xl brand-gradient text-white text-sm font-semibold cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              Reload Application
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function AuthenticatedWorkspace({
  uid,
  workspaceId,
}: {
  uid: string;
  workspaceId: string;
}) {
  const { syncWorkspaceMeta } = useAuth();
  const [activeSection, setActiveSection] = useState<NavigationSection>('dashboard');
  const store = useAcademicStore({
    uid,
    workspaceId,
    onSettingsSynced: (settings) => {
      syncWorkspaceMeta({
        schoolName: settings.schoolName,
        academicYear: settings.academicYear,
        schoolAddress: settings.schoolAddress,
        schoolPhone: settings.schoolPhone,
        principalName: settings.principalName,
        logoDataUrl: settings.logoDataUrl,
      });
    },
  });

  const handleNavigate = (section: NavigationSection) => {
    setActiveSection(section);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  if (store.loading) {
    return (
      <div className="min-h-screen bg-[#f4f6fb] flex flex-col items-center justify-center gap-3 p-6">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl brand-gradient text-white shadow-sm">
          <CalendarClock className="h-6 w-6" />
        </span>
        <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
          <span>Loading your school workspace…</span>
        </div>
      </div>
    );
  }

  if (store.loadError) {
    return (
      <div className="min-h-screen bg-[#f4f6fb] flex items-center justify-center p-6">
        <div className="max-w-md w-full bg-white rounded-2xl border border-rose-200 p-6 space-y-3 text-center">
          <AlertTriangle className="h-8 w-8 text-rose-600 mx-auto" />
          <h1 className="text-lg font-bold text-slate-900">Unable to load workspace</h1>
          <p className="text-xs text-slate-600 leading-relaxed">{store.loadError}</p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="h-10 px-4 rounded-xl brand-gradient text-white text-sm font-semibold cursor-pointer"
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  const renderActivePage = () => {
    switch (activeSection) {
      case 'dashboard':
        return <DashboardPage store={store} onNavigate={handleNavigate} />;
      case 'teachers':
        return <TeachersPage store={store} />;
      case 'classes':
        return <ClassesPage store={store} />;
      case 'subjects':
        return <SubjectsPage store={store} />;
      case 'assignments':
        return <AssignmentsPage store={store} onNavigate={handleNavigate} />;
      case 'assistant':
        return <AssistantPage store={store} onNavigate={handleNavigate} />;
      case 'timetable':
        return <TimetablePage store={store} onNavigate={handleNavigate} />;
      case 'reports':
        return <ReportsPage store={store} onNavigate={handleNavigate} />;
      case 'settings':
        return <SettingsPage store={store} />;
    }
  };

  return (
    <>
      <AppLayout
        store={store}
        activeSection={activeSection}
        onNavigate={handleNavigate}
      >
        {renderActivePage()}
      </AppLayout>

      <ToastContainer toasts={store.toasts} onDismiss={store.dismissToast} />
    </>
  );
}

function AppGate() {
  const {
    authReady,
    loadingProfile,
    firebaseUser,
    userProfile,
    workspace,
    signOutUser,
    markSetupCompleted,
  } = useAuth();

  if (!authReady || (firebaseUser && loadingProfile)) {
    return (
      <div className="min-h-screen bg-[#f4f6fb] flex flex-col items-center justify-center gap-3 p-6">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl brand-gradient text-white shadow-sm">
          <CalendarClock className="h-6 w-6" />
        </span>
        <div className="flex items-center gap-2 text-sm font-medium text-slate-700">
          <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
          <span>Verifying your Google session…</span>
        </div>
      </div>
    );
  }

  if (!firebaseUser) {
    return <LoginPage />;
  }

  if (!userProfile || !workspace) {
    return <LoginPage />;
  }

  if (!userProfile.setupCompleted) {
    return (
      <SetupWizard
        uid={firebaseUser.uid}
        workspaceId={workspace.workspaceId}
        adminEmail={userProfile.email}
        adminName={userProfile.displayName}
        initialSettings={{
          schoolName: workspace.schoolName,
          academicYear: workspace.academicYear,
          schoolAddress: workspace.schoolAddress,
          schoolPhone: workspace.schoolPhone,
          principalName: workspace.principalName,
          logoDataUrl: workspace.logoDataUrl,
        }}
        onComplete={(schoolName, academicYear) => {
          markSetupCompleted(schoolName, academicYear);
        }}
        onSignOut={() => void signOutUser()}
      />
    );
  }

  return (
    <AuthenticatedWorkspace
      key={workspace.workspaceId}
      uid={firebaseUser.uid}
      workspaceId={workspace.workspaceId}
    />
  );
}

export default function App() {
  return (
    <AppErrorBoundary>
      <AuthProvider>
        <AppGate />
      </AuthProvider>
    </AppErrorBoundary>
  );
}
