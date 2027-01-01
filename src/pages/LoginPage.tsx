import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  FileDown,
  Loader2,
  MessageSquareText,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '@/src/contexts/AuthContext';

const FEATURES = [
  {
    icon: ShieldCheck,
    title: 'Private Isolated Workspace',
    description:
      'Every administrator account manages its own school teachers, classes, subjects, and timetables in Cloud Firestore.',
    accent: 'bg-blue-50 text-blue-600',
  },
  {
    icon: CalendarClock,
    title: 'Conflict-Free Timetable Engine',
    description:
      'Constraint-based scheduling checks eligibility, availability, and weekly limits before generating class and teacher grids.',
    accent: 'bg-indigo-50 text-indigo-600',
  },
  {
    icon: FileDown,
    title: 'Printable PDF & Bulk ZIP Exports',
    description:
      'Export the master school timetable, individual teacher schedules, class timetables, or download every PDF together.',
    accent: 'bg-teal-50 text-teal-600',
  },
  {
    icon: MessageSquareText,
    title: 'Live AI Scheduling Assistant',
    description:
      'Ask questions about your real faculty workload, conflicts, and schedule settings with conversation history saved privately.',
    accent: 'bg-purple-50 text-purple-600',
  },
];

export function LoginPage() {
  const { signInWithGoogle, isSigningIn, authError, clearAuthError } = useAuth();

  return (
    <div className="min-h-screen bg-[#f4f6fb] flex items-center justify-center p-4 sm:p-6 lg:p-10">
      <div className="w-full max-w-5xl grid grid-cols-1 lg:grid-cols-12 rounded-3xl overflow-hidden bg-white border border-slate-200/80 shadow-xl shadow-slate-200/60">
        {/* Left: Brand & Value Panel */}
        <div className="lg:col-span-7 relative overflow-hidden brand-gradient text-white p-8 sm:p-10 lg:p-12 flex flex-col justify-between gap-10">
          <div
            className="absolute -top-20 -right-20 h-64 w-64 rounded-full bg-white/10 blur-3xl pointer-events-none"
            aria-hidden="true"
          />
          <div
            className="absolute -bottom-24 left-12 h-60 w-60 rounded-full bg-teal-300/20 blur-3xl pointer-events-none"
            aria-hidden="true"
          />

          <div className="relative space-y-6">
            <div className="inline-flex items-center gap-3">
              <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 border border-white/25 backdrop-blur-sm">
                <CalendarClock className="h-5 w-5 text-white" />
              </span>
              <div>
                <p className="font-display text-lg font-bold tracking-tight leading-tight">
                  Smart Timetable
                </p>
                <p className="text-xs text-blue-100/90">
                  School Scheduling Platform
                </p>
              </div>
            </div>

            <div className="space-y-3 max-w-xl">
              <h1 className="font-display text-3xl sm:text-4xl font-bold tracking-tight leading-[1.15]">
                Build conflict-free school timetables in minutes.
              </h1>
              <p className="text-sm sm:text-base text-blue-50/90 leading-relaxed">
                Sign in with your Google administrator account to create a fresh,
                private workspace for your institution, configure faculty rules,
                generate verified schedules, and export print-ready PDFs.
              </p>
            </div>
          </div>

          <div className="relative grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            {FEATURES.map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl bg-white/10 border border-white/15 p-4 backdrop-blur-xs space-y-1.5"
                >
                  <div className="flex items-center gap-2">
                    <Icon className="h-4 w-4 text-teal-200 shrink-0" />
                    <p className="text-xs font-semibold text-white">{item.title}</p>
                  </div>
                  <p className="text-[11px] text-blue-50/80 leading-relaxed">
                    {item.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Google Sign-In Card */}
        <div className="lg:col-span-5 p-8 sm:p-10 lg:p-12 flex flex-col justify-center bg-white">
          <div className="space-y-6">
            <div className="space-y-2">
              <p className="text-xs font-semibold tracking-wide text-indigo-600">
                Administrator Sign-In
              </p>
              <h2 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
                Sign in to your workspace
              </h2>
              <p className="text-sm text-slate-500 leading-relaxed">
                Use your Google account to access or create your isolated school
                timetable workspace. No demo data is preloaded.
              </p>
            </div>

            {authError && (
              <div
                role="alert"
                className="flex items-start gap-2.5 rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-900 leading-relaxed"
              >
                <AlertCircle className="h-4 w-4 text-rose-600 mt-0.5 shrink-0" />
                <div className="flex-1 space-y-1">
                  <p className="font-semibold text-rose-800">Sign-in error</p>
                  <p>{authError}</p>
                </div>
                <button
                  type="button"
                  onClick={clearAuthError}
                  className="text-rose-500 hover:text-rose-800 font-semibold cursor-pointer"
                >
                  Dismiss
                </button>
              </div>
            )}

            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              disabled={isSigningIn}
              className="w-full h-12 px-5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 active:bg-slate-100 text-slate-800 text-sm font-semibold shadow-xs transition-all flex items-center justify-center gap-3 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isSigningIn ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin text-indigo-600" />
                  <span>Signing in with Google…</span>
                </>
              ) : (
                <>
                  <svg
                    className="h-5 w-5 shrink-0"
                    viewBox="0 0 24 24"
                    aria-hidden="true"
                  >
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14A11.995 11.995 0 0 0 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.24A7.18 7.18 0 0 1 4.9 12c0-.78.14-1.53.38-2.24V6.62H1.29A11.995 11.995 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.99-3.14Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0A11.995 11.995 0 0 0 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                    />
                  </svg>
                  <span>Continue with Google</span>
                </>
              )}
            </button>

            <div className="pt-4 border-t border-slate-100 space-y-2.5 text-xs text-slate-500">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-teal-600 mt-0.5 shrink-0" />
                <span>
                  First-time logins open a guided school setup wizard.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-teal-600 mt-0.5 shrink-0" />
                <span>
                  Returning logins automatically restore your saved workspace data.
                </span>
              </div>
              <div className="flex items-start gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-teal-600 mt-0.5 shrink-0" />
                <span>
                  Protected by Firebase Authentication and per-account Cloud Firestore rules.
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
