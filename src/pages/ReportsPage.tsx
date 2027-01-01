import { useMemo } from 'react';
import { AlertCircle, CheckCircle2, Info, ArrowRight } from 'lucide-react';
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
import { computeSectionCoverage } from '@/src/services/academicService';
import { PageHeader } from '@/src/components/ui/PageHeader';
import { Button } from '@/src/components/ui/Button';

const PALETTE = ['#2563eb', '#7c3aed', '#0d9488', '#4f46e5', '#0891b2', '#9333ea'];

interface ReportsPageProps {
  store: AcademicStore;
  onNavigate: (section: NavigationSection) => void;
}

export function ReportsPage({ store, onNavigate }: ReportsPageProps) {
  const { state, metrics, workloadByTeacherId, actions } = store;

  const weeklySlotCapacity =
    state.settings.workingDays.length * state.settings.periodsPerDay;

  const teacherWorkloadData = useMemo(() => {
    return state.teachers.map((t) => {
      const w = workloadByTeacherId.get(t.id);
      const assigned = w?.assignedPeriods ?? 0;
      const remaining = Math.max(0, t.maxWeeklyPeriods - assigned);
      const shortName = t.name
        .replace(/^(Dr\.|Mr\.|Mrs\.|Ms\.|Prof\.)\s*/i, '')
        .split(' ')[0];
      return {
        name: shortName,
        Assigned: assigned,
        Remaining: remaining,
        Capacity: t.maxWeeklyPeriods,
      };
    });
  }, [state.teachers, workloadByTeacherId]);

  const subjectDistributionData = useMemo(() => {
    const map = new Map<string, { name: string; periods: number; assignments: number }>();
    for (const sub of state.subjects) {
      map.set(sub.id, { name: sub.name, periods: 0, assignments: 0 });
    }
    for (const asg of state.assignments) {
      const entry = map.get(asg.subjectId);
      if (entry) {
        entry.periods += asg.requiredWeeklyPeriods;
        entry.assignments += 1;
      }
    }
    return Array.from(map.values())
      .filter((x) => x.periods > 0)
      .sort((a, b) => b.periods - a.periods);
  }, [state.subjects, state.assignments]);

  const classCoverageData = useMemo(() => {
    const rows: Array<{ name: string; Assigned: number; Open: number }> = [];
    for (const cls of state.classes) {
      for (const sec of cls.sections) {
        const cov = computeSectionCoverage(
          cls.id,
          sec.id,
          state.assignments,
          state.settings
        );
        rows.push({
          name: `${cls.name.replace(' Grade', '').replace('Class ', 'C')}-${sec.name}`,
          Assigned: cov.assignedPeriods,
          Open: Math.max(0, weeklySlotCapacity - cov.assignedPeriods),
        });
      }
    }
    return rows;
  }, [state.classes, state.assignments, state.settings, weeklySlotCapacity]);

  const departmentShare = useMemo(() => {
    const counts = new Map<string, number>();
    const subjectById = new Map(state.subjects.map((s) => [s.id, s]));
    for (const asg of state.assignments) {
      const dept = subjectById.get(asg.subjectId)?.department ?? 'Other';
      counts.set(dept, (counts.get(dept) ?? 0) + asg.requiredWeeklyPeriods);
    }
    return Array.from(counts.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value);
  }, [state.subjects, state.assignments]);

  const avgUtilization = useMemo(() => {
    if (state.teachers.length === 0) return 0;
    const total = state.teachers.reduce(
      (sum, t) => sum + (workloadByTeacherId.get(t.id)?.utilizationPercent ?? 0),
      0
    );
    return Math.round(total / state.teachers.length);
  }, [state.teachers, workloadByTeacherId]);

  const emptySectionsCount = useMemo(() => {
    let count = 0;
    for (const cls of state.classes) {
      for (const sec of cls.sections) {
        const hasAny = state.assignments.some(
          (a) => a.classId === cls.id && a.sectionId === sec.id
        );
        if (!hasAny) count += 1;
      }
    }
    return count;
  }, [state.classes, state.assignments]);

  return (
    <div className="space-y-6">
      <PageHeader
        title="Reports & Analytics"
        description="Inspect teacher workload balance, weekly teaching period counts, subject distribution, class-wise coverage, and detected scheduling conflicts."
        actions={
          <Button variant="outline" onClick={actions.exportSnapshot}>
            Export Data Snapshot
          </Button>
        }
      />

      {/* Analytics KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          {
            label: 'Avg Teacher Utilization',
            value: `${avgUtilization}%`,
            meta: `Across ${state.teachers.length} faculty`,
            accent: 'text-indigo-700',
          },
          {
            label: 'Total Weekly Periods',
            value: metrics.totalAssignedPeriods,
            meta: `${state.assignments.length} mapped assignments`,
            accent: 'text-blue-700',
          },
          {
            label: 'Unmapped Sections',
            value: emptySectionsCount,
            meta: `Out of ${metrics.totalSections} total sections`,
            accent: emptySectionsCount > 0 ? 'text-amber-700' : 'text-teal-700',
          },
          {
            label: 'Active Issues / Warnings',
            value: metrics.conflicts.filter((c) => c.severity !== 'info').length,
            meta: `${metrics.errorConflictCount} critical errors`,
            accent: metrics.errorConflictCount > 0 ? 'text-red-700' : 'text-teal-700',
          },
        ].map((card) => (
          <div
            key={card.label}
            className="bg-white border border-slate-200/80 rounded-2xl p-5"
          >
            <p className="text-xs font-medium text-slate-500">{card.label}</p>
            <p
              className={`mt-2 font-display text-3xl font-bold tabular-nums ${card.accent}`}
            >
              {card.value}
            </p>
            <p className="mt-1 text-xs text-slate-500">{card.meta}</p>
          </div>
        ))}
      </div>

      {/* Charts Row 1 */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section className="lg:col-span-7 bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Teacher Workload Distribution
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Stacked comparison of assigned weekly periods vs. remaining capacity
            </p>
          </div>
          <div className="h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={teacherWorkloadData}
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
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="Assigned"
                  stackId="a"
                  fill="#4f46e5"
                  radius={[0, 0, 0, 0]}
                  maxBarSize={32}
                />
                <Bar
                  dataKey="Remaining"
                  stackId="a"
                  fill="#99f6e4"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={32}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="lg:col-span-5 bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Weekly Periods by Category
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Share of total teaching hours across departments
            </p>
          </div>
          {departmentShare.length === 0 ? (
            <div className="h-72 flex items-center justify-center text-sm text-slate-400">
              No assignment data yet.
            </div>
          ) : (
            <div className="h-72 w-full flex flex-col justify-between">
              <div className="h-48 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={departmentShare}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={46}
                      outerRadius={78}
                      paddingAngle={3}
                    >
                      {departmentShare.map((entry, idx) => (
                        <Cell
                          key={entry.name}
                          fill={PALETTE[idx % PALETTE.length]}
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
              <div className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs pt-2">
                {departmentShare.slice(0, 6).map((item, idx) => (
                  <div key={item.name} className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 min-w-0">
                      <span
                        className="h-2.5 w-2.5 rounded-sm shrink-0"
                        style={{ backgroundColor: PALETTE[idx % PALETTE.length] }}
                      />
                      <span className="truncate text-slate-700">{item.name}</span>
                    </span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {item.value}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>

      {/* Charts Row 2 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Subject Distribution
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Total assigned weekly periods per subject
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={subjectDistributionData}
                layout="vertical"
                margin={{ top: 0, right: 16, left: 20, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" horizontal={false} />
                <XAxis
                  type="number"
                  tick={{ fill: '#64748b', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  type="category"
                  dataKey="name"
                  width={120}
                  tick={{ fill: '#334155', fontSize: 12 }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(val: unknown) => [`${val} periods`, 'Weekly']}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #e2e8f0',
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="periods"
                  fill="#7c3aed"
                  radius={[0, 6, 6, 0]}
                  maxBarSize={20}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className="bg-white border border-slate-200/80 rounded-2xl p-5 sm:p-6">
          <div className="mb-4">
            <h2 className="text-base font-semibold text-slate-900">
              Class-wise Weekly Coverage
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Assigned periods vs. open weekly slots ({weeklySlotCapacity} slots/section)
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={classCoverageData}
                margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" vertical={false} />
                <XAxis
                  dataKey="name"
                  tick={{ fill: '#64748b', fontSize: 11 }}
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
                    fontSize: '12px',
                  }}
                />
                <Bar
                  dataKey="Assigned"
                  stackId="cov"
                  fill="#0d9488"
                  maxBarSize={28}
                />
                <Bar
                  dataKey="Open"
                  stackId="cov"
                  fill="#e2e8f0"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={28}
                />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>
      </div>

      {/* Scheduling Conflict Reports */}
      <section className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-baseline justify-between">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Scheduling Conflict & Validation Report
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Live checks across teacher caps, availability, section capacity, and
              eligibility
            </p>
          </div>
          <span className="font-mono text-xs text-slate-600 tabular-nums">
            {metrics.conflicts.length} item(s)
          </span>
        </div>

        {metrics.conflicts.length === 0 ? (
          <div className="p-8 text-center flex flex-col items-center">
            <CheckCircle2 className="h-8 w-8 text-teal-600 mb-2" />
            <p className="text-sm font-semibold text-slate-900">
              No scheduling conflicts detected
            </p>
            <p className="text-xs text-slate-500 mt-1">
              All configured records pass capacity and eligibility checks.
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100">
            {metrics.conflicts.map((item) => (
              <li
                key={item.id}
                className="px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/60 transition-colors"
              >
                <div className="flex items-start gap-3">
                  {item.severity === 'error' ? (
                    <AlertCircle className="h-4 w-4 text-red-600 mt-0.5 shrink-0" />
                  ) : item.severity === 'warning' ? (
                    <AlertCircle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
                  ) : (
                    <Info className="h-4 w-4 text-blue-600 mt-0.5 shrink-0" />
                  )}
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {item.title}
                      <span className="ml-2 text-xs font-normal text-slate-500">
                        · {item.category}
                      </span>
                    </p>
                    <p className="text-xs text-slate-600 mt-0.5">{item.detail}</p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate(item.targetSection)}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:text-indigo-900 cursor-pointer shrink-0 whitespace-nowrap"
                >
                  Resolve
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
