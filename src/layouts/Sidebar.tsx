import {
  LayoutDashboard,
  Users,
  Layers,
  BookOpen,
  ClipboardList,
  MessageSquareText,
  CalendarRange,
  BarChart3,
  Settings,
  X,
  CalendarClock,
} from 'lucide-react';
import { NavigationSection } from '@/src/types';

export interface NavItemConfig {
  id: NavigationSection;
  label: string;
  icon: typeof LayoutDashboard;
  group: 'overview' | 'academics' | 'planning' | 'system';
  accentClass: string;
}

export const NAVIGATION_ITEMS: NavItemConfig[] = [
  {
    id: 'dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    group: 'overview',
    accentClass: 'text-blue-600',
  },
  {
    id: 'teachers',
    label: 'Teacher Management',
    icon: Users,
    group: 'academics',
    accentClass: 'text-indigo-600',
  },
  {
    id: 'classes',
    label: 'Academic Management',
    icon: Layers,
    group: 'academics',
    accentClass: 'text-violet-600',
  },
  {
    id: 'subjects',
    label: 'Subject Management',
    icon: BookOpen,
    group: 'academics',
    accentClass: 'text-teal-600',
  },
  {
    id: 'assignments',
    label: 'Teaching Assignments',
    icon: ClipboardList,
    group: 'planning',
    accentClass: 'text-blue-600',
  },
  {
    id: 'assistant',
    label: 'AI Assistant',
    icon: MessageSquareText,
    group: 'planning',
    accentClass: 'text-purple-600',
  },
  {
    id: 'timetable',
    label: 'Timetable Generator',
    icon: CalendarRange,
    group: 'planning',
    accentClass: 'text-teal-600',
  },
  {
    id: 'reports',
    label: 'Reports & Analytics',
    icon: BarChart3,
    group: 'system',
    accentClass: 'text-indigo-600',
  },
  {
    id: 'settings',
    label: 'Settings',
    icon: Settings,
    group: 'system',
    accentClass: 'text-slate-600',
  },
];

const NAV_GROUPS: Array<{ id: NavItemConfig['group']; label: string }> = [
  { id: 'overview', label: 'Overview' },
  { id: 'academics', label: 'School Setup' },
  { id: 'planning', label: 'Scheduling' },
  { id: 'system', label: 'Insights & System' },
];

interface SidebarProps {
  activeSection: NavigationSection;
  onSelect: (section: NavigationSection) => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
  schoolName: string;
  academicYear: string;
  counts: {
    teachers: number;
    subjects: number;
    classes: number;
    assignments: number;
    conflicts: number;
  };
}

export function Sidebar({
  activeSection,
  onSelect,
  mobileOpen,
  onCloseMobile,
  schoolName,
  academicYear,
  counts,
}: SidebarProps) {
  const getCount = (id: NavigationSection): number | null => {
    switch (id) {
      case 'teachers':
        return counts.teachers;
      case 'classes':
        return counts.classes;
      case 'subjects':
        return counts.subjects;
      case 'assignments':
        return counts.assignments;
      case 'reports':
        return counts.conflicts > 0 ? counts.conflicts : null;
      default:
        return null;
    }
  };

  const navContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200/80">
      {/* Brand Lockup */}
      <div className="flex items-center justify-between gap-3 h-16 px-5 border-b border-slate-100 shrink-0">
        <button
          type="button"
          onClick={() => {
            onSelect('dashboard');
            onCloseMobile();
          }}
          className="flex items-center gap-3 text-left min-w-0 cursor-pointer"
        >
          <span className="flex h-9 w-9 items-center justify-center rounded-xl brand-gradient text-white shadow-sm shadow-indigo-500/25 shrink-0">
            <CalendarClock className="h-4 w-4" />
          </span>
          <span className="font-display text-[15px] font-bold tracking-tight text-slate-900 truncate whitespace-nowrap">
            Smart Timetable
          </span>
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden inline-flex items-center justify-center h-9 w-9 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer shrink-0"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Grouped Navigation */}
      <nav
        className="flex-1 overflow-y-auto px-3.5 py-4 space-y-5"
        aria-label="Main navigation"
      >
        {NAV_GROUPS.map((group) => {
          const items = NAVIGATION_ITEMS.filter((item) => item.group === group.id);
          return (
            <div key={group.id} className="space-y-1">
              <p className="px-3 pb-1 text-[11px] font-semibold tracking-wide text-slate-400">
                {group.label}
              </p>
              {items.map((item) => {
                const Icon = item.icon;
                const isActive = activeSection === item.id;
                const count = getCount(item.id);
                const isConflictBadge = item.id === 'reports' && count !== null;

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onSelect(item.id);
                      onCloseMobile();
                    }}
                    aria-current={isActive ? 'page' : undefined}
                    className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium transition-all duration-150 cursor-pointer text-left ${
                      isActive
                        ? 'bg-gradient-to-r from-blue-50 via-indigo-50/80 to-purple-50/70 text-indigo-900 shadow-xs ring-1 ring-indigo-200/70'
                        : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 min-w-0">
                      <Icon
                        className={`h-4 w-4 shrink-0 ${
                          isActive ? item.accentClass : 'text-slate-400'
                        }`}
                      />
                      <span className="truncate whitespace-nowrap">{item.label}</span>
                    </span>
                    {count !== null && (
                      <span
                        className={`text-xs font-mono tabular-nums shrink-0 ${
                          isConflictBadge
                            ? 'text-amber-700 font-semibold'
                            : isActive
                              ? 'text-indigo-700 font-semibold'
                              : 'text-slate-400'
                        }`}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </nav>

      {/* School Footer Card */}
      <div className="p-4 border-t border-slate-100 shrink-0">
        <div className="rounded-xl brand-gradient-soft border border-indigo-100/80 p-3.5">
          <p className="text-xs font-semibold text-slate-900 truncate" title={schoolName || 'New School Workspace'}>
            {schoolName || 'New School Workspace'}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-600">
            Academic Year {academicYear || 'Not set'}
          </p>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block lg:w-[264px] lg:shrink-0 lg:sticky lg:top-0 lg:h-screen">
        {navContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/40 backdrop-blur-[2px]"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-72 max-w-[85vw] h-full shadow-2xl">
            {navContent}
          </aside>
        </div>
      )}
    </>
  );
}
