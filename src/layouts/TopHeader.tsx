import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Menu,
  Search,
  Bell,
  Plus,
  ChevronDown,
  Users,
  BookOpen,
  Layers,
  ClipboardList,
  CalendarRange,
  Settings,
  Download,
  AlertCircle,
  CheckCircle2,
  LogOut,
} from 'lucide-react';
import { NavigationSection } from '@/src/types';
import { useAuth } from '@/src/contexts/AuthContext';
import { AcademicStore } from '@/src/hooks/useAcademicStore';
import { NAVIGATION_ITEMS } from '@/src/layouts/Sidebar';
import { formatRelativeTime, getInitials } from '@/src/utils/formatters';

interface TopHeaderProps {
  store: AcademicStore;
  activeSection: NavigationSection;
  onOpenMobileMenu: () => void;
  onNavigate: (section: NavigationSection) => void;
}

export function TopHeader({
  store,
  activeSection,
  onOpenMobileMenu,
  onNavigate,
}: TopHeaderProps) {
  const { userProfile, signOutUser } = useAuth();
  const { state, metrics, actions } = store;
  const current = NAVIGATION_ITEMS.find((item) => item.id === activeSection);
  const adminDisplayName = userProfile?.displayName || 'Administrator';
  const adminEmail = userProfile?.email || '';
  const adminInitials = getInitials(adminDisplayName);

  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [quickOpen, setQuickOpen] = useState(false);

  const headerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (headerRef.current && !headerRef.current.contains(event.target as Node)) {
        setSearchOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
        setQuickOpen(false);
      }
    };
    const handleEsc = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setSearchOpen(false);
        setNotifOpen(false);
        setProfileOpen(false);
        setQuickOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    window.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];

    const items: Array<{
      id: string;
      title: string;
      subtitle: string;
      section: NavigationSection;
      category: string;
    }> = [];

    for (const item of NAVIGATION_ITEMS) {
      if (item.label.toLowerCase().includes(q)) {
        items.push({
          id: `nav-${item.id}`,
          title: item.label,
          subtitle: 'Navigate to module',
          section: item.id,
          category: 'Page',
        });
      }
    }

    for (const t of state.teachers) {
      if (
        t.name.toLowerCase().includes(q) ||
        t.teacherCode.toLowerCase().includes(q) ||
        t.department.toLowerCase().includes(q)
      ) {
        items.push({
          id: `tch-${t.id}`,
          title: t.name,
          subtitle: `${t.teacherCode} · ${t.department}`,
          section: 'teachers',
          category: 'Teacher',
        });
      }
    }

    for (const s of state.subjects) {
      if (
        s.name.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        s.department.toLowerCase().includes(q)
      ) {
        items.push({
          id: `sub-${s.id}`,
          title: s.name,
          subtitle: `${s.code} · ${s.department}`,
          section: 'subjects',
          category: 'Subject',
        });
      }
    }

    for (const c of state.classes) {
      if (c.name.toLowerCase().includes(q)) {
        items.push({
          id: `cls-${c.id}`,
          title: c.name,
          subtitle: `${c.sections.length} section(s)`,
          section: 'classes',
          category: 'Class',
        });
      }
    }

    return items.slice(0, 8);
  }, [searchQuery, state.teachers, state.subjects, state.classes]);

  const closeAllMenus = () => {
    setNotifOpen(false);
    setProfileOpen(false);
    setQuickOpen(false);
    setSearchOpen(false);
  };

  const alertCount = metrics.conflicts.filter((c) => c.severity !== 'info').length;

  return (
    <header
      ref={headerRef}
      className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4"
    >
      {/* Left: Mobile Trigger + Title */}
      <div className="flex items-center gap-3 min-w-0 shrink-0">
        <button
          type="button"
          onClick={onOpenMobileMenu}
          aria-label="Open navigation menu"
          className="lg:hidden inline-flex items-center justify-center h-9 w-9 rounded-xl border border-slate-200 text-slate-600 hover:bg-slate-50 cursor-pointer shrink-0"
        >
          <Menu className="h-4 w-4" />
        </button>

        <div className="min-w-0">
          <p className="font-display text-sm sm:text-base font-bold text-slate-900 truncate whitespace-nowrap">
            {current?.label ?? 'Dashboard'}
          </p>
          <p className="hidden xl:block text-[11px] text-slate-500 truncate whitespace-nowrap">
            Smart Timetable Generator
          </p>
        </div>
      </div>

      {/* Center: Global Search */}
      <div className="relative flex-1 max-w-md hidden md:block">
        <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={searchQuery}
          onFocus={() => {
            setSearchOpen(true);
            setNotifOpen(false);
            setProfileOpen(false);
            setQuickOpen(false);
          }}
          onChange={(e) => {
            setSearchQuery(e.target.value);
            setSearchOpen(true);
          }}
          placeholder="Search teachers, subjects, classes, or pages..."
          aria-label="Global workspace search"
          className="w-full h-10 pl-10 pr-4 rounded-xl border border-slate-200 bg-slate-50/80 text-sm text-slate-900 placeholder:text-slate-400 hover:border-slate-300 focus:bg-white focus:border-indigo-500 transition-colors"
        />

        {searchOpen && searchQuery.trim().length > 0 && (
          <div className="absolute left-0 right-0 mt-2 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden z-50">
            {searchResults.length === 0 ? (
              <p className="px-4 py-4 text-sm text-slate-500 text-center">
                No matches for “{searchQuery.trim()}”
              </p>
            ) : (
              <ul className="divide-y divide-slate-100 max-h-80 overflow-y-auto">
                {searchResults.map((res) => (
                  <li key={res.id}>
                    <button
                      type="button"
                      onClick={() => {
                        onNavigate(res.section);
                        setSearchQuery('');
                        closeAllMenus();
                      }}
                      className="w-full px-4 py-2.5 text-left hover:bg-indigo-50/60 transition-colors cursor-pointer flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-slate-900 truncate">
                          {res.title}
                        </p>
                        <p className="text-xs text-slate-500 truncate">{res.subtitle}</p>
                      </div>
                      <span className="text-[11px] font-medium text-indigo-700 shrink-0">
                        {res.category}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* Right: Quick Action, Notifications, Profile */}
      <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
        {/* Quick Action Dropdown */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              const next = !quickOpen;
              closeAllMenus();
              setQuickOpen(next);
            }}
            className="inline-flex items-center gap-1.5 h-9 px-3 sm:px-3.5 rounded-xl brand-gradient text-white text-xs font-semibold shadow-sm shadow-indigo-500/20 hover:opacity-95 transition-opacity cursor-pointer whitespace-nowrap"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Quick Action</span>
            <ChevronDown className="h-3.5 w-3.5 opacity-80" />
          </button>

          {quickOpen && (
            <div className="absolute right-0 mt-2 w-56 bg-white border border-slate-200 rounded-xl shadow-xl py-1.5 z-50">
              {[
                {
                  label: 'Manage Teachers',
                  section: 'teachers' as NavigationSection,
                  icon: Users,
                  color: 'text-indigo-600',
                },
                {
                  label: 'Manage Classes',
                  section: 'classes' as NavigationSection,
                  icon: Layers,
                  color: 'text-violet-600',
                },
                {
                  label: 'Manage Subjects',
                  section: 'subjects' as NavigationSection,
                  icon: BookOpen,
                  color: 'text-teal-600',
                },
                {
                  label: 'New Teaching Assignment',
                  section: 'assignments' as NavigationSection,
                  icon: ClipboardList,
                  color: 'text-blue-600',
                },
                {
                  label: 'Timetable Generator',
                  section: 'timetable' as NavigationSection,
                  icon: CalendarRange,
                  color: 'text-teal-600',
                },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.section}
                    type="button"
                    onClick={() => {
                      onNavigate(item.section);
                      closeAllMenus();
                    }}
                    className="w-full px-3.5 py-2.5 text-left text-sm text-slate-700 hover:bg-slate-50 hover:text-slate-900 flex items-center gap-2.5 cursor-pointer"
                  >
                    <Icon className={`h-4 w-4 ${item.color}`} />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Notifications */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              const next = !notifOpen;
              closeAllMenus();
              setNotifOpen(next);
            }}
            aria-label="Open notifications"
            className="relative inline-flex items-center justify-center h-9 w-9 rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors cursor-pointer"
          >
            <Bell className="h-4 w-4" />
            {alertCount > 0 && (
              <span className="absolute -top-1 -right-1 h-4 min-w-[16px] px-1 rounded-full bg-purple-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {alertCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute right-0 mt-2 w-80 sm:w-96 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden z-50">
              <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between">
                <p className="text-sm font-semibold text-slate-900">Notifications</p>
                <span className="text-xs text-slate-500 tabular-nums">
                  {alertCount} validation alert{alertCount === 1 ? '' : 's'}
                </span>
              </div>
              <div className="max-h-80 overflow-y-auto divide-y divide-slate-100">
                {metrics.conflicts.slice(0, 4).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      onNavigate(item.targetSection);
                      closeAllMenus();
                    }}
                    className="w-full px-4 py-3 text-left hover:bg-slate-50 transition-colors cursor-pointer flex items-start gap-2.5"
                  >
                    <AlertCircle
                      className={`h-4 w-4 mt-0.5 shrink-0 ${
                        item.severity === 'error'
                          ? 'text-red-600'
                          : item.severity === 'warning'
                            ? 'text-amber-600'
                            : 'text-blue-600'
                      }`}
                    />
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900">{item.title}</p>
                      <p className="mt-0.5 text-xs text-slate-500 leading-relaxed">
                        {item.detail}
                      </p>
                    </div>
                  </button>
                ))}
                {state.activities.slice(0, 3).map((act) => (
                  <div
                    key={act.id}
                    className="px-4 py-3 flex items-start gap-2.5 bg-slate-50/40"
                  >
                    <CheckCircle2 className="h-4 w-4 mt-0.5 text-teal-600 shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-slate-900 truncate">
                        {act.entityName}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500">
                        {act.summary} · {formatRelativeTime(act.timestamp)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => {
                  onNavigate('reports');
                  closeAllMenus();
                }}
                className="w-full py-2.5 text-center text-xs font-semibold text-indigo-700 hover:bg-indigo-50/60 border-t border-slate-100 cursor-pointer"
              >
                View Full Validation Report
              </button>
            </div>
          )}
        </div>

        {/* Administrator Profile */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              const next = !profileOpen;
              closeAllMenus();
              setProfileOpen(next);
            }}
            aria-label="Open administrator menu"
            className="inline-flex items-center gap-2 h-9 pl-1.5 pr-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-gradient-to-br from-blue-600 to-violet-600 text-white text-[11px] font-bold shrink-0 overflow-hidden">
              {userProfile?.photoURL ? (
                <img
                  src={userProfile.photoURL}
                  alt={adminDisplayName}
                  className="h-full w-full object-cover"
                  referrerPolicy="no-referrer"
                />
              ) : (
                adminInitials
              )}
            </span>
            <span className="hidden sm:inline text-xs font-semibold text-slate-800 whitespace-nowrap max-w-[140px] truncate">
              {adminDisplayName}
            </span>
          </button>

          {profileOpen && (
            <div className="absolute right-0 mt-2 w-64 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden z-50">
              <div className="px-4 py-3 border-b border-slate-100">
                <p className="text-sm font-semibold text-slate-900 truncate">
                  {adminDisplayName}
                </p>
                {adminEmail && (
                  <p className="text-[11px] text-slate-500 truncate">{adminEmail}</p>
                )}
                <p className="text-[11px] text-indigo-700 font-medium truncate mt-1">
                  {state.settings.schoolName || 'New School Workspace'}
                </p>
              </div>
              <div className="py-1.5">
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('settings');
                    closeAllMenus();
                  }}
                  className="w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                >
                  <Settings className="h-4 w-4 text-slate-400" />
                  <span>Workspace Settings</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    actions.exportSnapshot();
                    closeAllMenus();
                  }}
                  className="w-full px-4 py-2 text-left text-sm text-slate-700 hover:bg-slate-50 flex items-center gap-2.5 cursor-pointer"
                >
                  <Download className="h-4 w-4 text-slate-400" />
                  <span>Export Data Snapshot</span>
                </button>
                <div className="my-1 border-t border-slate-100" />
                <button
                  type="button"
                  onClick={() => {
                    closeAllMenus();
                    void signOutUser();
                  }}
                  className="w-full px-4 py-2 text-left text-sm text-rose-700 hover:bg-rose-50 flex items-center gap-2.5 cursor-pointer"
                >
                  <LogOut className="h-4 w-4 text-rose-500" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
