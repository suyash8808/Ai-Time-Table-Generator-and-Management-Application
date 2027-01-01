import { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  Users,
  Eye,
  LayoutGrid,
  List,
} from 'lucide-react';
import { Teacher } from '@/src/types';
import { AcademicStore } from '@/src/hooks/useAcademicStore';
import { PageHeader } from '@/src/components/ui/PageHeader';
import { Button } from '@/src/components/ui/Button';
import { EmptyState } from '@/src/components/ui/EmptyState';
import { ConfirmDialog } from '@/src/components/ui/ConfirmDialog';
import { Select } from '@/src/components/ui/FormControls';
import { TeacherFormModal } from '@/src/components/teachers/TeacherFormModal';
import { TeacherProfileModal } from '@/src/components/teachers/TeacherProfileModal';
import { getInitials } from '@/src/utils/formatters';

interface TeachersPageProps {
  store: AcademicStore;
}

const AVATAR_GRADIENTS = [
  'from-blue-600 to-indigo-600',
  'from-violet-600 to-purple-600',
  'from-teal-600 to-cyan-600',
  'from-indigo-600 to-violet-600',
];

export function TeachersPage({ store }: TeachersPageProps) {
  const { state, workloadByTeacherId, actions } = store;
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');
  const [searchQuery, setSearchQuery] = useState('');
  const [subjectFilter, setSubjectFilter] = useState('all');
  const [qualificationFilter, setQualificationFilter] = useState('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingTeacher, setEditingTeacher] = useState<Teacher | null>(null);
  const [viewingTeacher, setViewingTeacher] = useState<Teacher | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Teacher | null>(null);

  const subjectById = useMemo(
    () => new Map(state.subjects.map((s) => [s.id, s])),
    [state.subjects]
  );

  const classById = useMemo(
    () => new Map(state.classes.map((c) => [c.id, c])),
    [state.classes]
  );

  const qualificationOptions = useMemo(() => {
    const set = new Set<string>();
    for (const t of state.teachers) {
      for (const q of t.qualifications) {
        if (q.trim()) set.add(q.trim());
      }
    }
    return Array.from(set).sort();
  }, [state.teachers]);

  const filteredTeachers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.teachers.filter((teacher) => {
      if (
        subjectFilter !== 'all' &&
        !teacher.eligibleSubjectIds.includes(subjectFilter)
      ) {
        return false;
      }
      if (
        qualificationFilter !== 'all' &&
        !teacher.qualifications.includes(qualificationFilter)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        teacher.name.toLowerCase().includes(q) ||
        teacher.teacherCode.toLowerCase().includes(q) ||
        (teacher.email?.toLowerCase().includes(q) ?? false) ||
        teacher.department.toLowerCase().includes(q) ||
        teacher.qualifications.some((qual) => qual.toLowerCase().includes(q)) ||
        teacher.specializations.some((spec) => spec.toLowerCase().includes(q))
      );
    });
  }, [state.teachers, searchQuery, subjectFilter, qualificationFilter]);

  const openAdd = () => {
    setEditingTeacher(null);
    setModalOpen(true);
  };

  const openEdit = (teacher: Teacher) => {
    setEditingTeacher(teacher);
    setModalOpen(true);
  };

  const handleSave = (
    payload: Omit<Teacher, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ) => {
    if (editingId) {
      actions.updateTeacher(editingId, payload);
    } else {
      actions.addTeacher(payload);
    }
  };

  const deleteImpactCount = deleteTarget
    ? state.assignments.filter((a) => a.teacherId === deleteTarget.id).length
    : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Teacher Management"
        description="Register faculty, manage qualifications and specializations, configure subject/class eligibility, weekly teaching period caps, and availability."
        actions={
          <Button
            variant="gradient"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={openAdd}
          >
            Add Teacher
          </Button>
        }
      />

      {/* Search, Filters & View Mode Switcher */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 flex flex-col lg:flex-row gap-3 items-stretch lg:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by name, Teacher ID, or specialization..."
            aria-label="Search teachers"
            className="w-full h-10 pl-10 pr-3 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-indigo-500 transition-colors"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-44">
            <Select
              value={subjectFilter}
              onChange={(e) => setSubjectFilter(e.target.value)}
              aria-label="Filter by eligible subject"
            >
              <option value="all">All Subjects</option>
              {state.subjects.map((sub) => (
                <option key={sub.id} value={sub.id}>
                  {sub.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="w-48">
            <Select
              value={qualificationFilter}
              onChange={(e) => setQualificationFilter(e.target.value)}
              aria-label="Filter by qualification"
            >
              <option value="all">All Qualifications</option>
              {qualificationOptions.map((qual) => (
                <option key={qual} value={qual}>
                  {qual}
                </option>
              ))}
            </Select>
          </div>

          <div
            className="inline-flex items-center p-1 bg-slate-100 rounded-xl"
            role="group"
            aria-label="Switch teacher layout"
          >
            <button
              type="button"
              onClick={() => setViewMode('table')}
              aria-label="Table layout"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'table'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="h-3.5 w-3.5" />
              Table
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              aria-label="Card layout"
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                viewMode === 'cards'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5" />
              Cards
            </button>
          </div>
        </div>
      </div>

      {/* Empty States */}
      {state.teachers.length === 0 ? (
        <div className="bg-white border border-slate-200/80 rounded-2xl">
          <EmptyState
            icon={<Users className="h-5 w-5" />}
            title="No teachers registered yet"
            description="Add teacher profiles with qualifications, eligible subjects, classes, weekly period limits, and availability."
            actionLabel="Add First Teacher"
            onAction={openAdd}
          />
        </div>
      ) : filteredTeachers.length === 0 ? (
        <div className="bg-white border border-slate-200/80 rounded-2xl">
          <EmptyState
            icon={<Search className="h-5 w-5" />}
            title="No matching teachers"
            description="Adjust your search text, subject filter, or qualification filter."
            actionLabel="Reset Filters"
            onAction={() => {
              setSearchQuery('');
              setSubjectFilter('all');
              setQualificationFilter('all');
            }}
          />
        </div>
      ) : viewMode === 'cards' ? (
        /* Card Layout */
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {filteredTeachers.map((teacher, idx) => {
            const workload = workloadByTeacherId.get(teacher.id);
            const assigned = workload?.assignedPeriods ?? 0;
            const max = teacher.maxWeeklyPeriods;
            const pct = max > 0 ? Math.min(100, Math.round((assigned / max) * 100)) : 0;
            const isOverloaded = assigned > max;
            const subNames = teacher.eligibleSubjectIds
              .map((id) => subjectById.get(id)?.name)
              .filter(Boolean) as string[];
            const clsNames = teacher.eligibleClassIds
              .map((id) => classById.get(id)?.name.replace(' Grade', ''))
              .filter(Boolean) as string[];

            return (
              <article
                key={teacher.id}
                className="bg-white border border-slate-200/80 rounded-2xl p-5 flex flex-col justify-between gap-4 hover:border-indigo-200 hover:shadow-md hover:shadow-indigo-500/5 transition-all"
              >
                <div className="space-y-4">
                  <div className="flex items-start justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => setViewingTeacher(teacher)}
                      className="flex items-center gap-3 text-left min-w-0 cursor-pointer group"
                    >
                      <span
                        className={`flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br ${
                          AVATAR_GRADIENTS[idx % AVATAR_GRADIENTS.length]
                        } text-white text-sm font-bold shrink-0 shadow-xs`}
                      >
                        {getInitials(teacher.name)}
                      </span>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-900 group-hover:text-indigo-700 truncate transition-colors">
                          {teacher.name}
                        </h3>
                        <p className="text-xs text-slate-500 font-mono">
                          {teacher.teacherCode} · {teacher.department}
                        </p>
                      </div>
                    </button>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div>
                      <span className="text-slate-400">Qualifications: </span>
                      <span className="text-slate-800 font-medium">
                        {teacher.qualifications.join(' · ')}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">Subjects: </span>
                      <span className="text-slate-800">
                        {subNames.length > 0 ? subNames.join(', ') : 'None'}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400">Classes: </span>
                      <span className="text-slate-700">
                        {clsNames.length > 0 ? clsNames.join(', ') : 'None'}
                      </span>
                    </div>
                  </div>

                  <div>
                    <div className="flex items-baseline justify-between text-xs tabular-nums">
                      <span className="text-slate-500">Weekly Workload</span>
                      <span
                        className={`font-mono font-semibold ${
                          isOverloaded ? 'text-red-700' : 'text-slate-900'
                        }`}
                      >
                        {assigned} / {max} periods
                      </span>
                    </div>
                    <div className="mt-1.5 h-2 w-full rounded-full bg-slate-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          isOverloaded
                            ? 'bg-red-500'
                            : pct >= 85
                              ? 'bg-amber-500'
                              : 'bg-gradient-to-r from-blue-600 to-teal-500'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                  <span className="text-xs text-slate-500">
                    {teacher.unavailableDays.length > 0
                      ? `Off ${teacher.unavailableDays.map((d) => d.slice(0, 3)).join(', ')}`
                      : 'Full week available'}
                  </span>
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setViewingTeacher(teacher)}
                      aria-label={`View profile for ${teacher.name}`}
                      className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(teacher)}
                      aria-label={`Edit ${teacher.name}`}
                      className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(teacher)}
                      aria-label={`Delete ${teacher.name}`}
                      className="h-8 w-8 inline-flex items-center justify-center rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        /* Table Layout */
        <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70">
                  <th className="py-3 px-5 text-xs font-medium text-slate-500 whitespace-nowrap">
                    Teacher
                  </th>
                  <th className="py-3 px-4 text-xs font-medium text-slate-500 whitespace-nowrap">
                    ID · Department
                  </th>
                  <th className="py-3 px-4 text-xs font-medium text-slate-500 whitespace-nowrap">
                    Qualifications & Focus
                  </th>
                  <th className="py-3 px-4 text-xs font-medium text-slate-500 whitespace-nowrap">
                    Eligible Subjects & Classes
                  </th>
                  <th className="py-3 px-4 text-xs font-medium text-slate-500 whitespace-nowrap">
                    Weekly Load
                  </th>
                  <th className="py-3 px-4 text-xs font-medium text-slate-500 whitespace-nowrap">
                    Availability
                  </th>
                  <th className="py-3 px-5 text-xs font-medium text-slate-500 text-right whitespace-nowrap">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredTeachers.map((teacher, idx) => {
                  const workload = workloadByTeacherId.get(teacher.id);
                  const assigned = workload?.assignedPeriods ?? 0;
                  const max = teacher.maxWeeklyPeriods;
                  const pct = max > 0 ? Math.min(100, Math.round((assigned / max) * 100)) : 0;
                  const isOverloaded = assigned > max;

                  const eligibleSubNames = teacher.eligibleSubjectIds
                    .map((id) => subjectById.get(id)?.name)
                    .filter(Boolean) as string[];
                  const eligibleClsNames = teacher.eligibleClassIds
                    .map((id) => classById.get(id)?.name.replace(' Grade', ''))
                    .filter(Boolean) as string[];

                  const blockedSummary =
                    teacher.unavailableDays.length > 0
                      ? `Off ${teacher.unavailableDays.map((d) => d.slice(0, 3)).join(', ')}`
                      : teacher.availabilityOverrides.length > 0
                        ? `${teacher.availabilityOverrides.length} slot override${
                            teacher.availabilityOverrides.length === 1 ? '' : 's'
                          }`
                        : 'Full week available';

                  return (
                    <tr
                      key={teacher.id}
                      className="hover:bg-slate-50/70 transition-colors align-top"
                    >
                      <td className="py-3.5 px-5 min-w-[210px]">
                        <button
                          type="button"
                          onClick={() => setViewingTeacher(teacher)}
                          className="flex items-center gap-3 text-left group cursor-pointer w-full"
                        >
                          <span
                            className={`flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br ${
                              AVATAR_GRADIENTS[idx % AVATAR_GRADIENTS.length]
                            } text-white text-xs font-bold shrink-0`}
                          >
                            {getInitials(teacher.name)}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 group-hover:text-indigo-700 truncate transition-colors">
                              {teacher.name}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {teacher.email || teacher.phone || 'No contact listed'}
                            </p>
                          </div>
                        </button>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <p className="font-mono text-xs font-medium text-slate-800 tabular-nums">
                          {teacher.teacherCode}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          {teacher.department}
                          {teacher.status === 'inactive' ? ' · Inactive' : ''}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 min-w-[180px] max-w-[240px]">
                        <p className="text-xs text-slate-800 leading-relaxed">
                          {teacher.qualifications.join(' · ')}
                        </p>
                        {teacher.specializations.length > 0 && (
                          <p className="mt-0.5 text-xs text-slate-500 truncate">
                            {teacher.specializations.join(', ')}
                          </p>
                        )}
                      </td>

                      <td className="py-3.5 px-4 min-w-[180px] max-w-[240px]">
                        <p className="text-xs font-medium text-slate-800 leading-relaxed">
                          {eligibleSubNames.length > 0 ? eligibleSubNames.join(', ') : 'None'}
                        </p>
                        <p className="mt-0.5 text-xs text-slate-500">
                          Classes:{' '}
                          {eligibleClsNames.length > 0 ? eligibleClsNames.join(', ') : 'None'}
                        </p>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap min-w-[130px]">
                        <div className="flex items-baseline justify-between gap-2 text-xs tabular-nums">
                          <span
                            className={`font-mono font-semibold ${
                              isOverloaded ? 'text-red-700' : 'text-slate-900'
                            }`}
                          >
                            {assigned} / {max}
                          </span>
                          <span className="text-slate-500">
                            {isOverloaded ? 'Over cap' : 'periods'}
                          </span>
                        </div>
                        <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${
                              isOverloaded
                                ? 'bg-red-500'
                                : pct >= 85
                                  ? 'bg-amber-500'
                                  : 'bg-gradient-to-r from-blue-600 to-teal-500'
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </td>

                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`text-xs ${
                            teacher.unavailableDays.length > 0
                              ? 'text-amber-800 font-medium'
                              : 'text-slate-600'
                          }`}
                        >
                          {blockedSummary}
                        </span>
                      </td>

                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewingTeacher(teacher)}
                            aria-label={`View profile for ${teacher.name}`}
                            className="inline-flex items-center justify-center h-8 w-8 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
                          >
                            <Eye className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(teacher)}
                            aria-label={`Edit ${teacher.name}`}
                            className="inline-flex items-center justify-center h-8 w-8 rounded-lg text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(teacher)}
                            aria-label={`Delete ${teacher.name}`}
                            className="inline-flex items-center justify-center h-8 w-8 rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <TeacherProfileModal
        open={Boolean(viewingTeacher)}
        onClose={() => setViewingTeacher(null)}
        teacher={viewingTeacher}
        workload={viewingTeacher ? workloadByTeacherId.get(viewingTeacher.id) : undefined}
        subjects={state.subjects}
        classes={state.classes}
        assignments={state.assignments}
        settings={state.settings}
        onEdit={openEdit}
      />

      <TeacherFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        teacher={editingTeacher}
        existingTeachers={state.teachers}
        subjects={state.subjects}
        classes={state.classes}
        settings={state.settings}
        onSave={handleSave}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) actions.deleteTeacher(deleteTarget.id);
        }}
        title="Delete Teacher Profile"
        description={
          deleteTarget
            ? `Are you sure you want to permanently remove ${deleteTarget.name} (${deleteTarget.teacherCode})?`
            : ''
        }
        impactNote={
          deleteImpactCount > 0
            ? `This teacher currently has ${deleteImpactCount} active teaching assignment(s). Deleting this profile will also clear those assignments.`
            : undefined
        }
        confirmLabel="Delete Teacher"
      />
    </div>
  );
}
