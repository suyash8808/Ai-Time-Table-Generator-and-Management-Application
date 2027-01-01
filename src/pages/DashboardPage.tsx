import { useMemo } from 'react';
import {
  Users,
  Layers,
  Grid2x2,
  BookOpen,
  ClipboardList,
  CalendarRange,
  ArrowRight,
  MessageSquareText,
  BarChart3,
  Clock,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { NavigationSection } from '@/src/types';
import { AcademicStore } from '@/src/hooks/useAcademicStore';
import { Button } from '@/src/components/ui/Button';
import { formatRelativeTime } from '@/src/utils/formatters';

const CHART_COLORS = ['#2563eb', '#7c3aed', '#0d9488', '#4f46e5', '#0891b2', '#9333ea'];

interface DashboardPageProps {
  store: AcademicStore;
  onNavigate: (section: NavigationSection) => void;
}

export function DashboardPage({ store, onNavigate }: DashboardPageProps) {
  const { state, metrics, workloadByTeacherId } = store;

  const hasTimetable = Boolean(state.generatedTimetable);
  const isDataReady = metrics.passedReadinessCount === metrics.readinessItems.length;
  const generationStatusLabel = hasTimetable
    ? 'Generated'
    : isDataReady
      ? 'Ready to Generate'
      : `${metrics.readinessItems.length - metrics.passedReadinessCount} Pending`;
  const generationStatusMeta = hasTimetable
    ? `${state.generatedTimetable?.metrics.totalSlotsScheduled ?? 0} periods scheduled`
    : 'Not generated yet';

  const kpiCards = [
    {
      label: 'Total Teachers',
      value: metrics.totalTeachers,
      meta: `${metrics.activeTeachers} active`,
      icon: Users,
      iconBg: 'bg-blue-50 text-blue-600',
      section: 'teachers' as NavigationSection,
    },
    {
      label: 'Total Classes',
      value: metrics.totalClasses,
      meta: 'Grade levels',
      icon: Layers,
      iconBg: 'bg-violet-50 text-violet-600',
      section: 'classes' as NavigationSection,
    },
    {
      label: 'Total Sections',
      value: metrics.totalSections,
      meta: 'Active classrooms',
      icon: Grid2x2,
      iconBg: 'bg-purple-50 text-purple-600',
      section: 'classes' as NavigationSection,
    },
    {
      label: 'Total Subjects',
      value: metrics.totalSubjects,
      meta: `${state.subjects.filter((s) => s.requiresLab).length} lab subjects`,
      icon: BookOpen,
      iconBg: 'bg-teal-50 text-teal-600',
      section: 'subjects' as NavigationSection,
    },
    {
      label: 'Teaching Assignments',
      value: metrics.totalAssignments,
      meta: `${metrics.totalAssignedPeriods} periods/wk`,
      icon: ClipboardList,
      iconBg: 'bg-indigo-50 text-indigo-600',
      section: 'assignments' as NavigationSection,
    },
    {
      label: 'Timetable Status',
      value: generationStatusLabel,
      meta: generationStatusMeta,
      icon: CalendarRange,
      iconBg: hasTimetable || isDataReady
        ? 'bg-emerald-50 text-emerald-600'
        : 'bg-amber-50 text-amber-600',
      isTextValue: true,
      section: 'timetable' as NavigationSection,
    },
  ];

  const workloadChartData = useMemo(() => {
    return state.teachers.slice(0, 8).map((teacher) => {
      const w = workloadByTeacherId.get(teacher.id);
      const shortName = teacher.name.replace(/^(Dr\.|Mr\.|Mrs\.|Ms\.|Prof\.)\s*/i, '').split(' ')[0];
      return {
        name: shortName,
        Assigned: w?.assignedPeriods ?? 0,
        Capacity: teacher.maxWeeklyPeriods,
      };
    });
  }, [state.teachers, workloadByTeacherId]);

  const categoryChartData = useMemo(() => {
    const counts = new Map<string, number>();
    const subjectById = new Map(state.subjects.map((s) => [s.id, s]));
    for (const asg of state.assignments) {
      const sub = subjectById.get(asg.subjectId);
      const dept = sub?.department ?? 'Other';
      counts.set(dept, (counts.get(dept) ?? 0) + asg.requiredWeeklyPeriods);
    }
    return Array.from(counts.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [state.assignments, state.subjects]);

  const quickActions = [
    {
      title: 'Add or Edit Teachers',
      desc: 'Profiles, qualifications & availability',
      section: 'teachers' as NavigationSection,
      icon: Users,
      tint: 'bg-blue-50 text-blue-600',
    },
    {
      title: 'Classes & Sections',
      desc: 'Organize grades, rooms & capacities',
      section: 'classes' as NavigationSection,
      icon: Layers,
      tint: 'bg-violet-50 text-violet-600',
    },
    {
      title: 'Assign Teachers',
      desc: 'Add-to-cart assignment builder',
      section: 'assignments' as NavigationSection,
      icon: ClipboardList,
      tint: 'bg-indigo-50 text-indigo-600',
    },
    {
      title: 'AI Assistant',
      desc: 'Prepare scheduling prompts & checks',
      section: 'assistant' as NavigationSection,
      icon: MessageSquareText,
      tint: 'bg-purple-50 text-purple-600',
    },
    {
      title: 'Timetable Generator',
      desc: 'Validate inputs & preview weekly grids',
      section: 'timetable' as NavigationSection,
      icon: CalendarRange,
      tint: 'bg-teal-50 text-teal-600',
    },
    {
      title: 'Reports & Analytics',
      desc: 'Workload balance & conflict reports',
      section: 'reports' as NavigationSection,
      icon: BarChart3,
      tint: 'bg-cyan-50 text-cyan-700',
    },
  ];

  return (
    <div className="space-y-6">
      {/* Compact Welcome Banner */}
      <section className="relative overflow-hidden rounded-2xl brand-gradient text-white p-6 sm:p-7 shadow-sm shadow-indigo-500/15">
        <div
          className="absolute -right-12 -top-12 h-52 w-52 rounded-full bg-white/10 blur-2xl pointer-events-none"
          aria-hidden="true"
        />
        <div
          className="absolute right-28 -bottom-16 h-44 w-44 rounded-full bg-teal-300/20 blur-2xl pointer-events-none"
          aria-hidden="true"
        />
        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-5">
          <div className="max-w-2xl">
            <h1 className="text-2xl sm:text-[26px] font-bold tracking-tight text-white">
              Welcome back, Administrator
            </h1>
            <p className="mt-1.5 text-sm text-blue-50/90 leading-relaxed">
              {state.settings.schoolName || 'Your School Workspace'} · Academic Year{' '}
              {state.settings.academicYear}. Configure your school structure, verify
              faculty workload, and generate conflict-free weekly timetables.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => onNavigate('assignments')}
              className="h-10 px-4 rounded-xl bg-white/15 hover:bg-white/25 border border-white/25 text-white text-sm font-medium transition-colors cursor-pointer whitespace-nowrap"
            >
              Manage Assignments
            </button>
            <button
              type="button"
              onClick={() => onNavigate('timetable')}
              className="h-10 px-4 rounded-xl bg-white text-indigo-700 hover:bg-blue-50 text-sm font-semibold shadow-sm transition-colors cursor-pointer whitespace-nowrap"
            >
              Open Timetable Generator
            </button>
          </div>
        </div>
      </section>

      {/* 6 KPI Summary Cards */}
      <section aria-label="Academic overview metrics">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {kpiCards.map((card) => {
            const Icon = card.icon;
            return (
              <button
                key={card.label}
                type="button"
                onClick={() => onNavigate(card.section)}
                className="group text-left bg-white border border-slate-200/80 rounded-2xl p-4 sm:p-5 hover:border-indigo-200 hover:shadow-md hover:shadow-indigo-500/5 transition-all cursor-pointer flex flex-col justify-between gap-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl ${card.iconBg}`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <ArrowRight className="h-4 w-4 text-slate-300 group-hover:text-indigo-600 group-hover:translate-x-0.5 transition-all" />
                </div>
                <div>
                  <p className="text-xs font-medium text-slate-500">{card.label}</p>
                  <p
                    className={`mt-1 font-display font-bold tracking-tight text-slate-900 tabular-nums ${
                      card.isTextValue ? 'text-base leading-snug' : 'text-2xl'
                    }`}
                  >
                    {card.value}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
                    {card.meta}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Overview Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6">
          <div className="flex items-baseline justify-between gap-3 mb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Teacher Workload Overview
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Assigned weekly periods compared to maximum capacity
              </p>
            </div>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onNavigate('reports')}
              rightIcon={<ArrowRight className="h-3.5 w-3.5" />}
            >
              Details
            </Button>
          </div>

          {workloadChartData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-slate-400">
              Add teachers to view workload distribution.
            </div>
          ) : (
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart
                  data={workloadChartData}
                  margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
                >
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                  <XAxis
                    dataKey="name"
                    tick={{ fill: '#64748b', fontSize: 12 }}
                    axisLine={{ stroke: '#e2e8f0' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#64748b', fontSize: 12 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      borderRadius: '12px',
                      border: '1px solid #e2e8f0',
                      boxShadow: '0 8px 24px rgba(15, 23, 42, 0.08)',
                      fontSize: '12px',
                    }}
                  />
                  <Bar
                    dataKey="Assigned"
                    fill="#4f46e5"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                  />
                  <Bar
                    dataKey="Capacity"
                    fill="#cbd5e1"
                    radius={[6, 6, 0, 0]}
                    maxBarSize={28}
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Subject Category Share
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Weekly periods grouped by academic department
            </p>
          </div>

          {categoryChartData.length === 0 ? (
            <div className="h-64 flex items-center justify-center text-sm text-slate-400">
              Add teaching assignments to view category breakdown.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryChartData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={48}
                      outerRadius={76}
                      paddingAngle={3}
                    >
                      {categoryChartData.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={CHART_COLORS[idx % CHART_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      formatter={(val: unknown) => [`${val} periods`, 'Weekly']}
                      contentStyle={{
                        borderRadius: '12px',
                        border: '1px solid #e2e8f0',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="space-y-2.5 text-xs">
                {categoryChartData.slice(0, 6).map((item, idx) => (
                  <li key={item.name} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-2 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-sm shrink-0"
                        style={{
                          backgroundColor: CHART_COLORS[idx % CHART_COLORS.length],
                        }}
                      />
                      <span className="text-slate-700 truncate">{item.name}</span>
                    </span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                      {item.value}p
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      {/* Quick Actions + Readiness + Recent Activity */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-5 space-y-3">
          <h2 className="text-base font-semibold text-slate-900">Quick Access</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {quickActions.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.section}
                  type="button"
                  onClick={() => onNavigate(item.section)}
                  className="group text-left bg-white border border-slate-200/80 rounded-2xl p-4 hover:border-indigo-200 hover:shadow-sm transition-all cursor-pointer"
                >
                  <span
                    className={`flex h-9 w-9 items-center justify-center rounded-xl ${item.tint}`}
                  >
                    <Icon className="h-4 w-4" />
                  </span>
                  <p className="mt-3 text-sm font-semibold text-slate-900 group-hover:text-indigo-700 transition-colors">
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500 leading-relaxed">
                    {item.desc}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        <section className="lg:col-span-4 bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
            <h2 className="text-base font-semibold text-slate-900">Recent Activities</h2>
            <Clock className="h-4 w-4 text-slate-400" />
          </div>
          <ul className="divide-y divide-slate-100 max-h-[340px] overflow-y-auto">
            {state.activities.length === 0 ? (
              <li className="px-5 py-10 text-center text-xs text-slate-400">
                No workspace activity yet. Add teachers, classes, or subjects to get started.
              </li>
            ) : (
              state.activities.slice(0, 6).map((act) => (
                <li key={act.id} className="px-5 py-3.5 hover:bg-slate-50/60 transition-colors">
                  <div className="flex items-baseline justify-between gap-2">
                    <p className="text-sm font-medium text-slate-900 truncate">
                      {act.entityName}
                    </p>
                    <span className="text-[11px] text-slate-400 whitespace-nowrap tabular-nums shrink-0">
                      {formatRelativeTime(act.timestamp)}
                    </span>
                  </div>
                  <p className="mt-0.5 text-xs text-slate-500 leading-relaxed">
                    {act.summary}
                  </p>
                </li>
              ))
            )}
          </ul>
        </section>

        <section className="lg:col-span-3 bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-baseline justify-between">
            <h2 className="text-base font-semibold text-slate-900">Readiness</h2>
            <span className="font-mono text-xs font-semibold text-indigo-700 tabular-nums">
              {metrics.passedReadinessCount}/{metrics.readinessItems.length}
            </span>
          </div>
          <ul className="divide-y divide-slate-100">
            {metrics.readinessItems.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  onClick={() => onNavigate(item.targetSection)}
                  className="w-full px-5 py-3 text-left hover:bg-slate-50 transition-colors cursor-pointer flex items-start gap-2.5"
                >
                  {item.passed ? (
                    <CheckCircle2 className="h-4 w-4 text-teal-600 mt-0.5 shrink-0" />
                  ) : (
                    <AlertCircle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
                  )}
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-900">{item.label}</p>
                    <p className="text-[11px] font-mono text-slate-500 tabular-nums">
                      {item.metricLabel}
                    </p>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
