import { useMemo, useState } from 'react';
import { Plus, Search, Pencil, Trash2, BookOpen } from 'lucide-react';
import { Subject } from '@/src/types';
import { AcademicStore } from '@/src/hooks/useAcademicStore';
import { PageHeader } from '@/src/components/ui/PageHeader';
import { Button } from '@/src/components/ui/Button';
import { EmptyState } from '@/src/components/ui/EmptyState';
import { ConfirmDialog } from '@/src/components/ui/ConfirmDialog';
import { Select } from '@/src/components/ui/FormControls';
import { SubjectFormModal } from '@/src/components/subjects/SubjectFormModal';

interface SubjectsPageProps {
  store: AcademicStore;
}

export function SubjectsPage({ store }: SubjectsPageProps) {
  const { state, actions } = store;
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [labFilter, setLabFilter] = useState<'all' | 'lab' | 'standard'>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingSubject, setEditingSubject] = useState<Subject | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Subject | null>(null);

  const categories = useMemo(() => {
    const set = new Set(state.subjects.map((s) => s.department));
    return Array.from(set).sort();
  }, [state.subjects]);

  const classById = useMemo(
    () => new Map(state.classes.map((c) => [c.id, c])),
    [state.classes]
  );

  const filteredSubjects = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return state.subjects.filter((subject) => {
      if (categoryFilter !== 'all' && subject.department !== categoryFilter) {
        return false;
      }
      if (labFilter === 'lab' && !subject.requiresLab) return false;
      if (labFilter === 'standard' && subject.requiresLab) return false;
      if (!q) return true;
      return (
        subject.name.toLowerCase().includes(q) ||
        subject.code.toLowerCase().includes(q) ||
        subject.department.toLowerCase().includes(q) ||
        (subject.description?.toLowerCase().includes(q) ?? false)
      );
    });
  }, [state.subjects, searchQuery, categoryFilter, labFilter]);

  const handleSave = (
    payload: Omit<Subject, 'id' | 'createdAt' | 'updatedAt'>,
    editingId?: string
  ) => {
    if (editingId) {
      actions.updateSubject(editingId, payload);
    } else {
      actions.addSubject(payload);
    }
  };

  const deleteImpactCount = deleteTarget
    ? state.assignments.filter((a) => a.subjectId === deleteTarget.id).length
    : 0;

  return (
    <div className="space-y-6">
      <PageHeader
        title="Subject Management"
        description="Maintain subject names, codes, categories, eligible teachers, applicable classes, and required weekly teaching periods."
        actions={
          <Button
            variant="gradient"
            leftIcon={<Plus className="h-4 w-4" />}
            onClick={() => {
              setEditingSubject(null);
              setModalOpen(true);
            }}
          >
            Add Subject
          </Button>
        }
      />

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200/80 rounded-2xl p-4 flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by subject name, code, or category..."
            aria-label="Search subjects"
            className="w-full h-10 pl-10 pr-3 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-teal-600 transition-colors"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="w-48">
            <Select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter by subject category"
            >
              <option value="all">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </Select>
          </div>

          <div
            className="inline-flex items-center p-1 bg-slate-100 rounded-xl"
            role="group"
            aria-label="Filter by facility type"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'lab', label: 'Lab' },
                { id: 'standard', label: 'Classroom' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setLabFilter(opt.id)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                  labFilter === opt.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
        {state.subjects.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="h-5 w-5" />}
            title="No subjects configured"
            description="Add curriculum subjects with categories, applicable classes, and weekly periods."
            actionLabel="Add First Subject"
            onAction={() => {
              setEditingSubject(null);
              setModalOpen(true);
            }}
          />
        ) : filteredSubjects.length === 0 ? (
          <EmptyState
            icon={<Search className="h-5 w-5" />}
            title="No matching subjects"
            description="Clear or adjust your search and filter options."
            actionLabel="Reset Filters"
            onAction={() => {
              setSearchQuery('');
              setCategoryFilter('all');
              setLabFilter('all');
            }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70">
                  <th className="py-3 px-5 text-xs font-medium text-slate-500 whitespace-nowrap">
                    Code
                  </th>
                  <th className="py-3 px-4 text-xs font-medium text-slate-500 whitespace-nowrap">
                    Subject Name
                  </th>
                  <th className="py-3 px-4 text-xs font-medium text-slate-500 whitespace-nowrap">
                    Category
                  </th>
                  <th className="py-3 px-4 text-xs font-medium text-slate-500 whitespace-nowrap">
                    Eligible Teachers
                  </th>
                  <th className="py-3 px-4 text-xs font-medium text-slate-500 whitespace-nowrap">
                    Applicable Classes
                  </th>
                  <th className="py-3 px-4 text-xs font-medium text-slate-500 whitespace-nowrap text-right">
                    Weekly Periods
                  </th>
                  <th className="py-3 px-5 text-xs font-medium text-slate-500 text-right whitespace-nowrap">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSubjects.map((subject) => {
                  const eligibleTeachers = state.teachers.filter((t) =>
                    t.eligibleSubjectIds.includes(subject.id)
                  );
                  const applicableNames =
                    subject.applicableClassIds && subject.applicableClassIds.length > 0
                      ? subject.applicableClassIds
                          .map((id) => classById.get(id)?.name.replace(' Grade', ''))
                          .filter(Boolean)
                          .join(', ')
                      : 'All classes';

                  return (
                    <tr key={subject.id} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3.5 px-5 font-mono text-xs font-semibold text-teal-700 whitespace-nowrap tabular-nums">
                        {subject.code}
                      </td>
                      <td className="py-3.5 px-4 min-w-[200px]">
                        <p className="text-sm font-semibold text-slate-900">
                          {subject.name}
                          {subject.requiresLab && (
                            <span className="ml-2 text-xs font-medium text-indigo-600">
                              · Lab
                            </span>
                          )}
                        </p>
                        {subject.description && (
                          <p className="mt-0.5 text-xs text-slate-500 line-clamp-1">
                            {subject.description}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-sm text-slate-600 whitespace-nowrap">
                        {subject.department}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-700 max-w-[220px]">
                        {eligibleTeachers.length > 0 ? (
                          <span className="line-clamp-1">
                            {eligibleTeachers.map((t) => t.name).join(', ')}
                          </span>
                        ) : (
                          <span className="text-amber-700 font-medium">None assigned</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-xs text-slate-600 whitespace-nowrap">
                        {applicableNames}
                      </td>
                      <td className="py-3.5 px-4 text-sm font-mono font-semibold text-slate-900 text-right whitespace-nowrap tabular-nums">
                        {subject.defaultWeeklyPeriods}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingSubject(subject);
                              setModalOpen(true);
                            }}
                            aria-label={`Edit ${subject.name}`}
                            className="inline-flex items-center justify-center h-8 w-8 rounded-lg text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(subject)}
                            aria-label={`Delete ${subject.name}`}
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
        )}
      </div>

      <SubjectFormModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        subject={editingSubject}
        existingSubjects={state.subjects}
        classes={state.classes}
        onSave={handleSave}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) actions.deleteSubject(deleteTarget.id);
        }}
        title="Delete Subject"
        description={
          deleteTarget
            ? `Are you sure you want to delete "${deleteTarget.name}" (${deleteTarget.code})?`
            : ''
        }
        impactNote={
          deleteImpactCount > 0
            ? `This subject is used in ${deleteImpactCount} teaching assignment(s) and will also be removed from teachers' eligible subjects.`
            : undefined
        }
        confirmLabel="Delete Subject"
      />
    </div>
  );
}
