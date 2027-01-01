import { useMemo, useState } from 'react';
import {
  Plus,
  Pencil,
  Trash2,
  Layers,
  ChevronDown,
  ChevronRight,
} from 'lucide-react';
import { SchoolClass, Section } from '@/src/types';
import { AcademicStore } from '@/src/hooks/useAcademicStore';
import { computeSectionCoverage } from '@/src/services/academicService';
import { PageHeader } from '@/src/components/ui/PageHeader';
import { Button } from '@/src/components/ui/Button';
import { EmptyState } from '@/src/components/ui/EmptyState';
import { ConfirmDialog } from '@/src/components/ui/ConfirmDialog';
import {
  ClassFormModal,
  SectionFormModal,
} from '@/src/components/classes/ClassModals';

interface ClassesPageProps {
  store: AcademicStore;
}

export function ClassesPage({ store }: ClassesPageProps) {
  const { state, actions } = store;
  const [expandedIds, setExpandedIds] = useState<string[]>(() =>
    state.classes.map((c) => c.id)
  );
  const [classModalOpen, setClassModalOpen] = useState(false);
  const [editingClass, setEditingClass] = useState<SchoolClass | null>(null);
  const [deleteClassTarget, setDeleteClassTarget] = useState<SchoolClass | null>(null);

  const [sectionModalOpen, setSectionModalOpen] = useState(false);
  const [sectionParentClass, setSectionParentClass] = useState<SchoolClass | null>(null);
  const [editingSection, setEditingSection] = useState<Section | null>(null);
  const [deleteSectionTarget, setDeleteSectionTarget] = useState<{
    schoolClass: SchoolClass;
    section: Section;
  } | null>(null);

  const teacherById = useMemo(
    () => new Map(state.teachers.map((t) => [t.id, t])),
    [state.teachers]
  );

  const weeklySlotCapacity =
    state.settings.workingDays.length * state.settings.periodsPerDay;

  const toggleExpand = (classId: string) => {
    setExpandedIds((prev) =>
      prev.includes(classId) ? prev.filter((id) => id !== classId) : [...prev, classId]
    );
  };

  const expandAll = () => setExpandedIds(state.classes.map((c) => c.id));
  const collapseAll = () => setExpandedIds([]);

  const handleSaveClass = (
    payload: {
      name: string;
      numericLevel: number;
      academicTrack?: string;
      initialSections?: string[];
    },
    editingId?: string
  ) => {
    if (editingId) {
      actions.updateClass(editingId, {
        name: payload.name,
        numericLevel: payload.numericLevel,
        academicTrack: payload.academicTrack,
      });
    } else {
      actions.addClass(payload);
    }
  };

  const handleSaveSection = (
    classId: string,
    payload: Omit<Section, 'id'>,
    editingSectionId?: string
  ) => {
    if (editingSectionId) {
      actions.updateSection(classId, editingSectionId, payload);
    } else {
      actions.addSection(classId, payload);
    }
    if (!expandedIds.includes(classId)) {
      setExpandedIds((prev) => [...prev, classId]);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Academic Management"
        description="Manage classes and expandable sections with classroom numbers, capacities, class teachers, and period allocation progress."
        actions={
          <>
            {state.classes.length > 0 && (
              <Button
                variant="outline"
                size="sm"
                onClick={
                  expandedIds.length === state.classes.length ? collapseAll : expandAll
                }
              >
                {expandedIds.length === state.classes.length
                  ? 'Collapse All'
                  : 'Expand All'}
              </Button>
            )}
            <Button
              variant="gradient"
              leftIcon={<Plus className="h-4 w-4" />}
              onClick={() => {
                setEditingClass(null);
                setClassModalOpen(true);
              }}
            >
              Add Class
            </Button>
          </>
        }
      />

      {state.classes.length === 0 ? (
        <div className="bg-white border border-slate-200/80 rounded-2xl">
          <EmptyState
            icon={<Layers className="h-5 w-5" />}
            title="No classes configured yet"
            description="Create grade levels such as Class 9, Class 10, Class 11, and Class 12, then add sections like A, B, and C."
            actionLabel="Add First Class"
            onAction={() => {
              setEditingClass(null);
              setClassModalOpen(true);
            }}
          />
        </div>
      ) : (
        <div className="space-y-4">
          {state.classes.map((schoolClass) => {
            const isExpanded = expandedIds.includes(schoolClass.id);
            const totalCapacity = schoolClass.sections.reduce(
              (sum, s) => sum + s.capacity,
              0
            );
            const totalClassPeriods = state.assignments
              .filter((a) => a.classId === schoolClass.id)
              .reduce((sum, a) => sum + a.requiredWeeklyPeriods, 0);

            return (
              <section
                key={schoolClass.id}
                className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden transition-shadow hover:shadow-sm"
              >
                {/* Expandable Header */}
                <div className="px-5 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <button
                    type="button"
                    onClick={() => toggleExpand(schoolClass.id)}
                    aria-expanded={isExpanded}
                    className="flex items-center gap-3 text-left min-w-0 cursor-pointer flex-1"
                  >
                    <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-700 shrink-0">
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4" />
                      ) : (
                        <ChevronRight className="h-4 w-4" />
                      )}
                    </span>
                    <div className="min-w-0">
                      <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
                        {schoolClass.name}
                      </h2>
                      <p className="text-xs text-slate-500 tabular-nums mt-0.5">
                        Level {schoolClass.numericLevel}
                        {schoolClass.academicTrack ? ` · ${schoolClass.academicTrack}` : ''}
                        {' · '}
                        {schoolClass.sections.length} section
                        {schoolClass.sections.length === 1 ? '' : 's'}
                        {' · '}
                        {totalCapacity} seats · {totalClassPeriods} weekly periods
                      </p>
                    </div>
                  </button>

                  <div className="flex items-center gap-2 shrink-0 pl-11 sm:pl-0">
                    <Button
                      variant="outline"
                      size="sm"
                      leftIcon={<Plus className="h-3.5 w-3.5" />}
                      onClick={() => {
                        setSectionParentClass(schoolClass);
                        setEditingSection(null);
                        setSectionModalOpen(true);
                      }}
                    >
                      Add Section
                    </Button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingClass(schoolClass);
                        setClassModalOpen(true);
                      }}
                      aria-label={`Edit ${schoolClass.name}`}
                      className="inline-flex items-center justify-center h-9 w-9 rounded-xl border border-slate-200 text-slate-500 hover:text-indigo-700 hover:bg-indigo-50 transition-colors cursor-pointer"
                    >
                      <Pencil className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteClassTarget(schoolClass)}
                      aria-label={`Delete ${schoolClass.name}`}
                      className="inline-flex items-center justify-center h-9 w-9 rounded-xl border border-slate-200 text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                {/* Expandable Sections Grid */}
                {isExpanded && (
                  <div className="border-t border-slate-100 bg-slate-50/40 p-5 sm:p-6">
                    {schoolClass.sections.length === 0 ? (
                      <div className="text-center py-6 text-sm text-slate-500">
                        No sections added for {schoolClass.name} yet. Click “Add Section” to
                        create Section A.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {schoolClass.sections.map((section) => {
                          const coverage = computeSectionCoverage(
                            schoolClass.id,
                            section.id,
                            state.assignments,
                            state.settings
                          );
                          const classTeacher = section.classTeacherId
                            ? teacherById.get(section.classTeacherId)
                            : undefined;
                          const pct =
                            weeklySlotCapacity > 0
                              ? Math.min(
                                  100,
                                  Math.round(
                                    (coverage.assignedPeriods / weeklySlotCapacity) * 100
                                  )
                                )
                              : 0;
                          const over = coverage.assignedPeriods > weeklySlotCapacity;

                          return (
                            <div
                              key={section.id}
                              className="bg-white border border-slate-200/80 rounded-xl p-4 flex flex-col justify-between gap-3"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div>
                                  <h3 className="text-sm font-bold text-slate-900">
                                    Section {section.name}
                                  </h3>
                                  <p className="text-xs font-mono text-slate-500 mt-0.5 tabular-nums">
                                    Room {section.roomNumber} · {section.capacity} students
                                  </p>
                                </div>
                                <div className="inline-flex items-center gap-0.5">
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setSectionParentClass(schoolClass);
                                      setEditingSection(section);
                                      setSectionModalOpen(true);
                                    }}
                                    aria-label={`Edit Section ${section.name}`}
                                    className="h-7 w-7 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-indigo-700 hover:bg-indigo-50 cursor-pointer"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setDeleteSectionTarget({ schoolClass, section })
                                    }
                                    aria-label={`Delete Section ${section.name}`}
                                    className="h-7 w-7 inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-700 hover:bg-red-50 cursor-pointer"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </div>
                              </div>

                              <p className="text-xs text-slate-600">
                                Class teacher:{' '}
                                <span className="font-medium text-slate-900">
                                  {classTeacher ? classTeacher.name : 'Unassigned'}
                                </span>
                              </p>

                              <div>
                                <div className="flex items-baseline justify-between text-xs tabular-nums">
                                  <span className="text-slate-500">
                                    {coverage.assignmentCount} subject
                                    {coverage.assignmentCount === 1 ? '' : 's'}
                                  </span>
                                  <span
                                    className={`font-mono font-semibold ${
                                      over ? 'text-red-700' : 'text-slate-800'
                                    }`}
                                  >
                                    {coverage.assignedPeriods} / {weeklySlotCapacity} periods
                                  </span>
                                </div>
                                <div className="mt-1.5 h-1.5 w-full rounded-full bg-slate-100 overflow-hidden">
                                  <div
                                    className={`h-full rounded-full ${
                                      over
                                        ? 'bg-red-500'
                                        : 'bg-gradient-to-r from-violet-600 to-teal-500'
                                    }`}
                                    style={{ width: `${pct}%` }}
                                  />
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}

      <ClassFormModal
        open={classModalOpen}
        onClose={() => setClassModalOpen(false)}
        schoolClass={editingClass}
        existingClasses={state.classes}
        onSave={handleSaveClass}
      />

      <SectionFormModal
        open={sectionModalOpen}
        onClose={() => setSectionModalOpen(false)}
        schoolClass={sectionParentClass}
        section={editingSection}
        teachers={state.teachers}
        onSave={handleSaveSection}
      />

      <ConfirmDialog
        open={Boolean(deleteClassTarget)}
        onClose={() => setDeleteClassTarget(null)}
        onConfirm={() => {
          if (deleteClassTarget) actions.deleteClass(deleteClassTarget.id);
        }}
        title="Delete Class"
        description={
          deleteClassTarget
            ? `Are you sure you want to delete ${deleteClassTarget.name} and all ${deleteClassTarget.sections.length} section(s)?`
            : ''
        }
        impactNote={
          deleteClassTarget
            ? `This will also remove any teaching assignments linked to ${deleteClassTarget.name}.`
            : undefined
        }
        confirmLabel="Delete Class"
      />

      <ConfirmDialog
        open={Boolean(deleteSectionTarget)}
        onClose={() => setDeleteSectionTarget(null)}
        onConfirm={() => {
          if (deleteSectionTarget) {
            actions.deleteSection(
              deleteSectionTarget.schoolClass.id,
              deleteSectionTarget.section.id
            );
          }
        }}
        title="Remove Section"
        description={
          deleteSectionTarget
            ? `Are you sure you want to remove Section ${deleteSectionTarget.section.name} from ${deleteSectionTarget.schoolClass.name}?`
            : ''
        }
        impactNote="Any teaching assignments mapped to this section will also be cleared."
        confirmLabel="Remove Section"
      />
    </div>
  );
}
