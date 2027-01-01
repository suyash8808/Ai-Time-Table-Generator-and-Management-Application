import { useMemo, useState } from 'react';
import {
  Plus,
  Minus,
  Trash2,
  Pencil,
  ShoppingBag,
  Search,
  Check,
  AlertCircle,
  ClipboardList,
} from 'lucide-react';
import { NavigationSection, TeachingAssignment } from '@/src/types';
import { AcademicStore } from '@/src/hooks/useAcademicStore';
import { computeSectionCoverage } from '@/src/services/academicService';
import { PageHeader } from '@/src/components/ui/PageHeader';
import { Button } from '@/src/components/ui/Button';
import { EmptyState } from '@/src/components/ui/EmptyState';
import { ConfirmDialog } from '@/src/components/ui/ConfirmDialog';
import { FormField, Select, Textarea } from '@/src/components/ui/FormControls';
import { EditAssignmentModal } from '@/src/components/assignments/EditAssignmentModal';
import { generateId } from '@/src/utils/formatters';

interface CartItem {
  tempId: string;
  classId: string;
  sectionId: string;
  subjectId: string;
  teacherId: string;
  requiredWeeklyPeriods: number;
  notes?: string;
}

interface AssignmentsPageProps {
  store: AcademicStore;
  onNavigate: (section: NavigationSection) => void;
}

export function AssignmentsPage({ store, onNavigate }: AssignmentsPageProps) {
  const { state, workloadByTeacherId, actions, notify } = store;

  // Selection configurator state
  const [selectedClassId, setSelectedClassId] = useState<string>(
    state.classes[0]?.id ?? ''
  );
  const activeClass = useMemo(
    () => state.classes.find((c) => c.id === selectedClassId) ?? state.classes[0] ?? null,
    [state.classes, selectedClassId]
  );

  const [selectedSectionId, setSelectedSectionId] = useState<string>(
    activeClass?.sections[0]?.id ?? ''
  );
  const activeSection = useMemo(
    () =>
      activeClass?.sections.find((s) => s.id === selectedSectionId) ??
      activeClass?.sections[0] ??
      null,
    [activeClass, selectedSectionId]
  );

  const [selectedSubjectId, setSelectedSubjectId] = useState<string>('');
  const [selectedTeacherId, setSelectedTeacherId] = useState<string>('');
  const [requiredPeriods, setRequiredPeriods] = useState<number>(4);
  const [notes, setNotes] = useState<string>('');
  const [formError, setFormError] = useState<string>('');

  // Staging cart
  const [cartItems, setCartItems] = useState<CartItem[]>([]);

  // Saved table filters & modals
  const [tableSearch, setTableSearch] = useState('');
  const [tableClassFilter, setTableClassFilter] = useState('all');
  const [tableTeacherFilter, setTableTeacherFilter] = useState('all');
  const [tableSubjectFilter, setTableSubjectFilter] = useState('all');
  const [editingAssignment, setEditingAssignment] = useState<TeachingAssignment | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<TeachingAssignment | null>(null);

  const classById = useMemo(
    () => new Map(state.classes.map((c) => [c.id, c])),
    [state.classes]
  );
  const subjectById = useMemo(
    () => new Map(state.subjects.map((s) => [s.id, s])),
    [state.subjects]
  );
  const teacherById = useMemo(
    () => new Map(state.teachers.map((t) => [t.id, t])),
    [state.teachers]
  );

  const activeSubjects = useMemo(
    () => state.subjects.filter((s) => s.status === 'active'),
    [state.subjects]
  );

  const isPairAlreadyMapped = (classId: string, sectionId: string, subjectId: string) => {
    const inSaved = state.assignments.some(
      (a) =>
        a.classId === classId && a.sectionId === sectionId && a.subjectId === subjectId
    );
    const inCart = cartItems.some(
      (c) =>
        c.classId === classId && c.sectionId === sectionId && c.subjectId === subjectId
    );
    return inSaved || inCart;
  };

  const eligibleTeachers = useMemo(() => {
    if (!activeClass || !selectedSubjectId) return [];
    return state.teachers.filter(
      (t) =>
        t.status === 'active' &&
        t.eligibleClassIds.includes(activeClass.id) &&
        t.eligibleSubjectIds.includes(selectedSubjectId)
    );
  }, [state.teachers, activeClass, selectedSubjectId]);

  const queuedPeriodsByTeacher = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of cartItems) {
      map.set(item.teacherId, (map.get(item.teacherId) ?? 0) + item.requiredWeeklyPeriods);
    }
    return map;
  }, [cartItems]);

  const handleClassChange = (classId: string) => {
    setSelectedClassId(classId);
    const nextClass = state.classes.find((c) => c.id === classId);
    setSelectedSectionId(nextClass?.sections[0]?.id ?? '');
    setSelectedTeacherId('');
    setFormError('');
  };

  const handleSubjectSelect = (subjectId: string) => {
    setSelectedSubjectId(subjectId);
    setSelectedTeacherId('');
    setFormError('');
    const sub = subjectById.get(subjectId);
    if (sub) setRequiredPeriods(sub.defaultWeeklyPeriods);
  };

  const handleAddToCart = () => {
    setFormError('');
    if (!activeClass) return setFormError('Select a class first.');
    if (!activeSection) return setFormError('Select a section for this class.');
    if (!selectedSubjectId) return setFormError('Choose a subject from the catalog.');
    if (isPairAlreadyMapped(activeClass.id, activeSection.id, selectedSubjectId)) {
      return setFormError(
        'This subject is already assigned or queued in the cart for the selected section.'
      );
    }
    if (!selectedTeacherId) {
      return setFormError('Select an eligible teacher for this assignment.');
    }
    if (requiredPeriods < 1 || requiredPeriods > 15) {
      return setFormError('Weekly periods must be between 1 and 15.');
    }

    const newItem: CartItem = {
      tempId: generateId('cart'),
      classId: activeClass.id,
      sectionId: activeSection.id,
      subjectId: selectedSubjectId,
      teacherId: selectedTeacherId,
      requiredWeeklyPeriods: requiredPeriods,
      notes: notes.trim() || undefined,
    };

    setCartItems((prev) => [newItem, ...prev]);
    setSelectedSubjectId('');
    setSelectedTeacherId('');
    setNotes('');
    notify(
      'success',
      'Added to assignment cart',
      `${activeClass.name} – ${activeSection.name} · ${subjectById.get(newItem.subjectId)?.name ?? 'Subject'}`
    );
  };

  const updateCartPeriods = (tempId: string, delta: number) => {
    setCartItems((prev) =>
      prev.map((item) => {
        if (item.tempId !== tempId) return item;
        const nextVal = Math.max(1, Math.min(15, item.requiredWeeklyPeriods + delta));
        return { ...item, requiredWeeklyPeriods: nextVal };
      })
    );
  };

  const removeCartItem = (tempId: string) => {
    setCartItems((prev) => prev.filter((item) => item.tempId !== tempId));
  };

  const handleCommitCart = () => {
    if (cartItems.length === 0) return;
    actions.addAssignmentsBatch(
      cartItems.map((item) => ({
        classId: item.classId,
        sectionId: item.sectionId,
        subjectId: item.subjectId,
        teacherId: item.teacherId,
        requiredWeeklyPeriods: item.requiredWeeklyPeriods,
        notes: item.notes,
      }))
    );
    setCartItems([]);
  };

  const cartTotalPeriods = cartItems.reduce(
    (sum, item) => sum + item.requiredWeeklyPeriods,
    0
  );

  const activeSectionCoverage =
    activeClass && activeSection
      ? computeSectionCoverage(
          activeClass.id,
          activeSection.id,
          state.assignments,
          state.settings
        )
      : null;

  const activeSectionQueuedPeriods =
    activeClass && activeSection
      ? cartItems
          .filter(
            (item) =>
              item.classId === activeClass.id && item.sectionId === activeSection.id
          )
          .reduce((sum, item) => sum + item.requiredWeeklyPeriods, 0)
      : 0;

  const filteredSavedAssignments = useMemo(() => {
    const q = tableSearch.trim().toLowerCase();
    return state.assignments.filter((asg) => {
      if (tableClassFilter !== 'all' && asg.classId !== tableClassFilter) {
        return false;
      }
      if (tableTeacherFilter !== 'all' && asg.teacherId !== tableTeacherFilter) {
        return false;
      }
      if (tableSubjectFilter !== 'all' && asg.subjectId !== tableSubjectFilter) {
        return false;
      }
      if (!q) return true;
      const cls = classById.get(asg.classId);
      const sec = cls?.sections.find((s) => s.id === asg.sectionId);
      const sub = subjectById.get(asg.subjectId);
      const tch = teacherById.get(asg.teacherId);
      return (
        (cls?.name.toLowerCase().includes(q) ?? false) ||
        (sec?.name.toLowerCase().includes(q) ?? false) ||
        (sub?.name.toLowerCase().includes(q) ?? false) ||
        (sub?.code.toLowerCase().includes(q) ?? false) ||
        (tch?.name.toLowerCase().includes(q) ?? false)
      );
    });
  }, [
    state.assignments,
    tableSearch,
    tableClassFilter,
    tableTeacherFilter,
    tableSubjectFilter,
    classById,
    subjectById,
    teacherById,
  ]);

  const missingPrerequisites =
    state.classes.length === 0 ||
    state.subjects.length === 0 ||
    state.teachers.length === 0;

  return (
    <div className="space-y-8">
      <PageHeader
        title="Teaching Assignments"
        description="Connect class, section, subject, eligible teacher, and required weekly periods using the guided assignment cart before committing records to the table below."
        actions={
          cartItems.length > 0 ? (
            <Button onClick={handleCommitCart}>
              Save {cartItems.length} Queued Assignment{cartItems.length === 1 ? '' : 's'}
            </Button>
          ) : undefined
        }
      />

      {missingPrerequisites ? (
        <div className="bg-white border border-slate-200 rounded-xl">
          <EmptyState
            icon={<ClipboardList className="h-5 w-5" />}
            title="Complete core academic data first"
            description="Teaching assignments require at least one class with sections, one subject, and one teacher profile."
            actionLabel="Go to Classes & Sections"
            onAction={() => onNavigate('classes')}
            secondaryActionLabel="Go to Teachers"
            onSecondaryAction={() => onNavigate('teachers')}
          />
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
          {/* Guided Configurator */}
          <section className="xl:col-span-8 bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Select Assignment
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Eligible teachers are automatically filtered by class and subject eligibility.
                </p>
              </div>
              {activeSectionCoverage && activeClass && activeSection && (
                <p className="text-xs font-mono text-slate-600 tabular-nums shrink-0">
                  {activeClass.name} – {activeSection.name}:{' '}
                  {activeSectionCoverage.assignedPeriods + activeSectionQueuedPeriods} /{' '}
                  {activeSectionCoverage.weeklyCapacity} periods planned
                </p>
              )}
            </div>

            <div className="p-5 sm:p-6 space-y-6">
              {/* Step 1: Class & Section */}
              <div className="space-y-3">
                <p className="text-xs font-semibold text-slate-500">
                  1. Class & Section
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField label="Class" htmlFor="asg-class">
                    <Select
                      id="asg-class"
                      value={activeClass?.id ?? ''}
                      onChange={(e) => handleClassChange(e.target.value)}
                    >
                      {state.classes.map((cls) => (
                        <option key={cls.id} value={cls.id}>
                          {cls.name} ({cls.sections.length} section
                          {cls.sections.length === 1 ? '' : 's'})
                        </option>
                      ))}
                    </Select>
                  </FormField>

                  <FormField label="Section" htmlFor="asg-section">
                    {activeClass && activeClass.sections.length > 0 ? (
                      <div className="flex flex-wrap gap-2">
                        {activeClass.sections.map((sec) => {
                          const isSelected = activeSection?.id === sec.id;
                          return (
                            <button
                              key={sec.id}
                              type="button"
                              onClick={() => {
                                setSelectedSectionId(sec.id);
                                setFormError('');
                              }}
                              className={`h-10 px-4 rounded-lg border text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                                isSelected
                                  ? 'bg-slate-900 border-slate-900 text-white'
                                  : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                              }`}
                            >
                              Section {sec.name}
                            </button>
                          );
                        })}
                      </div>
                    ) : (
                      <p className="text-xs text-amber-700 pt-2">
                        No sections in this class. Add a section first.
                      </p>
                    )}
                  </FormField>
                </div>
              </div>

              {/* Step 2: Subject */}
              <div className="space-y-3 pt-5 border-t border-slate-100">
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-500">
                    2. Subject
                  </p>
                  <span className="text-xs text-slate-400">
                    Already assigned items are disabled
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                  {activeSubjects.map((sub) => {
                    const mapped =
                      activeClass && activeSection
                        ? isPairAlreadyMapped(activeClass.id, activeSection.id, sub.id)
                        : false;
                    const isSelected = selectedSubjectId === sub.id;

                    return (
                      <button
                        key={sub.id}
                        type="button"
                        disabled={mapped}
                        onClick={() => handleSubjectSelect(sub.id)}
                        className={`text-left p-3.5 rounded-lg border transition-colors cursor-pointer disabled:cursor-not-allowed ${
                          mapped
                            ? 'border-slate-100 bg-slate-50 text-slate-400'
                            : isSelected
                              ? 'border-blue-600 bg-blue-50/70 text-slate-900'
                              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60 text-slate-900'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <span className="text-sm font-semibold leading-snug">
                            {sub.name}
                          </span>
                          {mapped ? (
                            <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                          ) : isSelected ? (
                            <span className="h-4 w-4 rounded-full bg-blue-700 text-white flex items-center justify-center shrink-0">
                              <Check className="h-2.5 w-2.5" />
                            </span>
                          ) : null}
                        </div>
                        <p className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                          {sub.code} · {sub.defaultWeeklyPeriods}p/wk
                          {sub.requiresLab ? ' · Lab' : ''}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Step 3: Eligible Teacher & Required Weekly Periods */}
              <div className="space-y-4 pt-5 border-t border-slate-100">
                <p className="text-xs font-semibold text-slate-500">
                  3. Eligible Teacher & Weekly Periods
                </p>

                {!selectedSubjectId ? (
                  <p className="text-sm text-slate-500 py-3 px-4 rounded-lg bg-slate-50 border border-dashed border-slate-200">
                    Choose a subject above to display eligible teachers and remaining capacity.
                  </p>
                ) : eligibleTeachers.length === 0 ? (
                  <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 text-sm text-amber-900 flex items-start gap-2.5">
                    <AlertCircle className="h-4 w-4 mt-0.5 shrink-0" />
                    <div>
                      <p className="font-medium">No eligible teachers found</p>
                      <p className="mt-0.5 text-xs text-amber-800">
                        Update a teacher profile to mark them eligible for {activeClass?.name}{' '}
                        and {subjectById.get(selectedSubjectId)?.name}.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {eligibleTeachers.map((teacher) => {
                      const workload = workloadByTeacherId.get(teacher.id);
                      const queued = queuedPeriodsByTeacher.get(teacher.id) ?? 0;
                      const projected = (workload?.assignedPeriods ?? 0) + queued;
                      const remaining = teacher.maxWeeklyPeriods - projected;
                      const isSelected = selectedTeacherId === teacher.id;
                      const willExceed = remaining < requiredPeriods;

                      return (
                        <button
                          key={teacher.id}
                          type="button"
                          onClick={() => {
                            setSelectedTeacherId(teacher.id);
                            setFormError('');
                          }}
                          className={`text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                            isSelected
                              ? 'border-blue-600 bg-blue-50/70'
                              : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                          }`}
                        >
                          <div className="flex items-baseline justify-between gap-2">
                            <span className="text-sm font-semibold text-slate-900">
                              {teacher.name}
                            </span>
                            <span className="font-mono text-xs text-slate-500">
                              {teacher.teacherCode}
                            </span>
                          </div>
                          <p className="mt-1 text-xs text-slate-500 tabular-nums">
                            {projected} / {teacher.maxWeeklyPeriods} periods allocated
                            {' · '}
                            <span
                              className={
                                willExceed
                                  ? 'text-amber-700 font-medium'
                                  : 'text-emerald-700 font-medium'
                              }
                            >
                              {remaining >= 0
                                ? `${remaining} remaining`
                                : `${Math.abs(remaining)} over cap`}
                            </span>
                          </p>
                        </button>
                      );
                    })}
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                  <FormField label="Required Weekly Periods" htmlFor="asg-periods-stepper">
                    <div className="inline-flex items-center border border-slate-200 rounded-lg bg-white overflow-hidden">
                      <button
                        type="button"
                        onClick={() => setRequiredPeriods((p) => Math.max(1, p - 1))}
                        aria-label="Decrease weekly periods"
                        className="h-10 w-10 flex items-center justify-center text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                      >
                        <Minus className="h-4 w-4" />
                      </button>
                      <input
                        id="asg-periods-stepper"
                        type="number"
                        min={1}
                        max={15}
                        value={requiredPeriods}
                        onChange={(e) =>
                          setRequiredPeriods(
                            Math.max(1, Math.min(15, Number(e.target.value) || 1))
                          )
                        }
                        className="h-10 w-16 text-center font-mono text-sm font-semibold text-slate-900 border-x border-slate-200 tabular-nums"
                      />
                      <button
                        type="button"
                        onClick={() => setRequiredPeriods((p) => Math.min(15, p + 1))}
                        aria-label="Increase weekly periods"
                        className="h-10 w-10 flex items-center justify-center text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
                      >
                        <Plus className="h-4 w-4" />
                      </button>
                    </div>
                  </FormField>

                  <FormField label="Scheduling Notes" htmlFor="asg-notes" hint="Optional">
                    <Textarea
                      id="asg-notes"
                      rows={1}
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="e.g., Lab block or morning preference"
                      className="min-h-[40px]"
                    />
                  </FormField>
                </div>

                {formError && (
                  <p role="alert" className="text-xs font-medium text-red-600">
                    {formError}
                  </p>
                )}

                <div className="pt-2 flex items-center justify-end gap-3">
                  <Button
                    type="button"
                    leftIcon={<ShoppingBag className="h-4 w-4" />}
                    onClick={handleAddToCart}
                  >
                    Add to Assignment Cart
                  </Button>
                </div>
              </div>
            </div>
          </section>

          {/* Assignment Cart */}
          <aside className="xl:col-span-4 xl:sticky xl:top-24 bg-white border border-slate-200 rounded-xl overflow-hidden flex flex-col">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ShoppingBag className="h-4 w-4 text-blue-700" />
                <h2 className="text-base font-semibold text-slate-900">
                  Assignment Cart
                </h2>
              </div>
              <span className="font-mono text-xs font-medium text-slate-600 tabular-nums">
                {cartItems.length} item{cartItems.length === 1 ? '' : 's'}
              </span>
            </div>

            {cartItems.length === 0 ? (
              <div className="px-6 py-10 text-center">
                <p className="text-sm font-medium text-slate-700">Your queue is empty</p>
                <p className="mt-1 text-xs text-slate-500 leading-relaxed">
                  Choose a class, section, subject, teacher, and weekly periods on the left,
                  then add to review before saving.
                </p>
              </div>
            ) : (
              <>
                <ul className="divide-y divide-slate-100 max-h-[380px] overflow-y-auto">
                  {cartItems.map((item) => {
                    const cls = classById.get(item.classId);
                    const sec = cls?.sections.find((s) => s.id === item.sectionId);
                    const sub = subjectById.get(item.subjectId);
                    const tch = teacherById.get(item.teacherId);

                    return (
                      <li key={item.tempId} className="px-5 py-3.5 space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-slate-900 truncate">
                              {sub?.name ?? 'Subject'}
                            </p>
                            <p className="text-xs text-slate-500 truncate">
                              {cls?.name} – Section {sec?.name} · {tch?.name}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeCartItem(item.tempId)}
                            aria-label="Remove from cart"
                            className="text-slate-400 hover:text-red-600 transition-colors cursor-pointer shrink-0 p-1"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="flex items-center justify-between gap-2">
                          <div className="inline-flex items-center border border-slate-200 rounded-md overflow-hidden">
                            <button
                              type="button"
                              onClick={() => updateCartPeriods(item.tempId, -1)}
                              aria-label="Decrease periods"
                              className="h-7 w-7 flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                              <Minus className="h-3 w-3" />
                            </button>
                            <span className="px-2.5 font-mono text-xs font-medium text-slate-900 tabular-nums">
                              {item.requiredWeeklyPeriods}p
                            </span>
                            <button
                              type="button"
                              onClick={() => updateCartPeriods(item.tempId, 1)}
                              aria-label="Increase periods"
                              className="h-7 w-7 flex items-center justify-center text-slate-600 hover:bg-slate-100 cursor-pointer"
                            >
                              <Plus className="h-3 w-3" />
                            </button>
                          </div>
                          <span className="text-xs text-slate-500 tabular-nums">
                            {item.requiredWeeklyPeriods} periods / week
                          </span>
                        </div>
                      </li>
                    );
                  })}
                </ul>

                <div className="px-5 py-4 bg-slate-50 border-t border-slate-200 space-y-3">
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="text-slate-600">Total queued periods</span>
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {cartTotalPeriods} / week
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setCartItems([])}
                      className="flex-1"
                    >
                      Clear Queue
                    </Button>
                    <Button size="sm" onClick={handleCommitCart} className="flex-[2]">
                      Save All ({cartItems.length})
                    </Button>
                  </div>
                </div>
              </>
            )}
          </aside>
        </div>
      )}

      {/* Saved Assignments Structured Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Saved Teaching Assignments
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {state.assignments.length} active mapping(s) ·{' '}
              {state.assignments.reduce((sum, a) => sum + a.requiredWeeklyPeriods, 0)}{' '}
              total weekly periods
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <div className="relative w-full sm:w-48">
              <Search className="h-4 w-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={tableSearch}
                onChange={(e) => setTableSearch(e.target.value)}
                placeholder="Search..."
                aria-label="Filter saved assignments"
                className="w-full h-10 pl-9 pr-3 rounded-lg border border-slate-200 bg-white text-sm text-slate-900 placeholder:text-slate-400 hover:border-slate-300 focus:border-indigo-500 transition-colors"
              />
            </div>

            <div className="w-full sm:w-36">
              <Select
                value={tableClassFilter}
                onChange={(e) => setTableClassFilter(e.target.value)}
                aria-label="Filter assignments by class"
              >
                <option value="all">All Classes</option>
                {state.classes.map((cls) => (
                  <option key={cls.id} value={cls.id}>
                    {cls.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="w-full sm:w-44">
              <Select
                value={tableTeacherFilter}
                onChange={(e) => setTableTeacherFilter(e.target.value)}
                aria-label="Filter assignments by teacher"
              >
                <option value="all">All Teachers</option>
                {state.teachers.map((tch) => (
                  <option key={tch.id} value={tch.id}>
                    {tch.name}
                  </option>
                ))}
              </Select>
            </div>

            <div className="w-full sm:w-44">
              <Select
                value={tableSubjectFilter}
                onChange={(e) => setTableSubjectFilter(e.target.value)}
                aria-label="Filter assignments by subject"
              >
                <option value="all">All Subjects</option>
                {state.subjects.map((sub) => (
                  <option key={sub.id} value={sub.id}>
                    {sub.name}
                  </option>
                ))}
              </Select>
            </div>
          </div>
        </div>

        {state.assignments.length === 0 ? (
          <EmptyState
            icon={<ClipboardList className="h-5 w-5" />}
            title="No saved assignments yet"
            description="Use the selector above to add subject-teacher pairings to your cart and save them."
          />
        ) : filteredSavedAssignments.length === 0 ? (
          <EmptyState
            icon={<Search className="h-5 w-5" />}
            title="No matching assignments"
            description="Adjust your search text, teacher, class, or subject filter."
            actionLabel="Reset Filters"
            onAction={() => {
              setTableSearch('');
              setTableClassFilter('all');
              setTableTeacherFilter('all');
              setTableSubjectFilter('all');
            }}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/70">
                  <th className="py-3 px-5 text-xs font-medium text-slate-500">Class</th>
                  <th className="py-3 px-4 text-xs font-medium text-slate-500">Section</th>
                  <th className="py-3 px-4 text-xs font-medium text-slate-500">Subject</th>
                  <th className="py-3 px-4 text-xs font-medium text-slate-500">Teacher</th>
                  <th className="py-3 px-4 text-xs font-medium text-slate-500 text-right">
                    Weekly Periods
                  </th>
                  <th className="py-3 px-4 text-xs font-medium text-slate-500">Notes</th>
                  <th className="py-3 px-5 text-xs font-medium text-slate-500 text-right">
                    Actions
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredSavedAssignments.map((asg) => {
                  const cls = classById.get(asg.classId);
                  const sec = cls?.sections.find((s) => s.id === asg.sectionId);
                  const sub = subjectById.get(asg.subjectId);
                  const tch = teacherById.get(asg.teacherId);

                  return (
                    <tr key={asg.id} className="hover:bg-slate-50/60 transition-colors">
                      <td className="py-3 px-5 text-sm font-semibold text-slate-900 whitespace-nowrap">
                        {cls?.name ?? 'Unknown'}
                      </td>
                      <td className="py-3 px-4 text-sm text-slate-700 whitespace-nowrap">
                        Section {sec?.name ?? '?'}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="text-sm font-medium text-slate-900">
                          {sub?.name ?? 'Unknown'}
                        </p>
                        <p className="font-mono text-xs text-slate-500">{sub?.code}</p>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="text-sm text-slate-900">{tch?.name ?? 'Unknown'}</p>
                        <p className="font-mono text-xs text-slate-500">
                          {tch?.teacherCode}
                        </p>
                      </td>
                      <td className="py-3 px-4 font-mono text-sm font-semibold text-slate-900 text-right whitespace-nowrap tabular-nums">
                        {asg.requiredWeeklyPeriods}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-500 max-w-[220px] truncate">
                        {asg.notes ?? '—'}
                      </td>
                      <td className="py-3 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setEditingAssignment(asg)}
                            aria-label="Edit assignment"
                            className="inline-flex items-center justify-center h-8 w-8 rounded-lg text-slate-500 hover:text-blue-700 hover:bg-blue-50 transition-colors cursor-pointer"
                          >
                            <Pencil className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(asg)}
                            aria-label="Remove assignment"
                            className="inline-flex items-center justify-center h-8 w-8 rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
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
      </section>

      <EditAssignmentModal
        open={Boolean(editingAssignment)}
        onClose={() => setEditingAssignment(null)}
        assignment={editingAssignment}
        allAssignments={state.assignments}
        classes={state.classes}
        subjects={state.subjects}
        teachers={state.teachers}
        onSave={actions.updateAssignment}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        onConfirm={() => {
          if (deleteTarget) actions.deleteAssignment(deleteTarget.id);
        }}
        title="Remove Teaching Assignment"
        description="Are you sure you want to remove this class-subject-teacher assignment from the active list?"
        confirmLabel="Remove"
      />
    </div>
  );
}
