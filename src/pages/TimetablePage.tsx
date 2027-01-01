import { useEffect, useMemo, useState } from 'react';
import {
  CalendarRange,
  CheckCircle2,
  AlertCircle,
  AlertTriangle,
  Play,
  RotateCcw,
  Trash2,
  Loader2,
  ShieldCheck,
  ArrowRight,
  FileDown,
  FileArchive,
} from 'lucide-react';
import {
  ALL_DAYS,
  DayOfWeek,
  NavigationSection,
  TimetableSlot,
  TimetableValidationIssue,
} from '@/src/types';
import { AcademicStore } from '@/src/hooks/useAcademicStore';
import { PageHeader } from '@/src/components/ui/PageHeader';
import { Button } from '@/src/components/ui/Button';
import { Select, Input } from '@/src/components/ui/FormControls';
import {
  computeDailyPeriodWindows,
  getUpcomingWeekOptions,
} from '@/src/utils/formatters';
import { generateTimetableRemote } from '@/src/services/timetableApiClient';
import {
  downloadBulkTimetablesZip,
  downloadClassTimetablePdf,
  downloadMasterTimetablePdf,
  downloadTeacherTimetablePdf,
} from '@/src/services/pdfExportService';

type TimetableTab = 'class-wise' | 'teacher-wise';

interface TimetablePageProps {
  store: AcademicStore;
  onNavigate: (section: NavigationSection) => void;
}

const SUBJECT_COLOR_PALETTE = [
  'bg-blue-50/90 border-blue-200/80 text-blue-950',
  'bg-purple-50/90 border-purple-200/80 text-purple-950',
  'bg-teal-50/90 border-teal-200/80 text-teal-950',
  'bg-indigo-50/90 border-indigo-200/80 text-indigo-950',
  'bg-cyan-50/90 border-cyan-200/80 text-cyan-950',
  'bg-emerald-50/90 border-emerald-200/80 text-emerald-950',
  'bg-amber-50/90 border-amber-200/80 text-amber-950',
  'bg-rose-50/90 border-rose-200/80 text-rose-950',
  'bg-violet-50/90 border-violet-200/80 text-violet-950',
];

export function TimetablePage({ store, onNavigate }: TimetablePageProps) {
  const { state, metrics, actions, notify } = store;
  const [activeTab, setActiveTab] = useState<TimetableTab>('class-wise');

  const allSectionKeys = useMemo(() => {
    const keys: string[] = [];
    for (const cls of state.classes) {
      for (const sec of cls.sections) {
        keys.push(`${cls.id}::${sec.id}`);
      }
    }
    return keys;
  }, [state.classes]);

  const [selectedSectionKeys, setSelectedSectionKeys] = useState<string[]>(allSectionKeys);
  const [isGenerating, setIsGenerating] = useState(false);
  const [isExportingZip, setIsExportingZip] = useState(false);
  const [generationErrors, setGenerationErrors] = useState<TimetableValidationIssue[]>(
    []
  );
  const [generationWarnings, setGenerationWarnings] = useState<
    TimetableValidationIssue[]
  >([]);
  const [generationMessage, setGenerationMessage] = useState<{
    type: 'success' | 'error';
    text: string;
  } | null>(null);

  // Keep selected keys pruned if sections are removed
  useEffect(() => {
    setSelectedSectionKeys((prev) => {
      const valid = new Set(allSectionKeys);
      const filtered = prev.filter((k) => valid.has(k));
      if (filtered.length === prev.length) return prev;
      return filtered.length > 0 ? filtered : allSectionKeys;
    });
  }, [allSectionKeys]);

  const weekOptions = useMemo(() => getUpcomingWeekOptions(8), []);
  const [selectedWeekId, setSelectedWeekId] = useState<string>(
    state.generatedTimetable?.weekId ?? weekOptions[0]?.id ?? ''
  );
  const selectedWeek =
    weekOptions.find((w) => w.id === selectedWeekId) ?? weekOptions[0];

  const [selectedClassId, setSelectedClassId] = useState<string>(
    state.classes[0]?.id ?? ''
  );
  const selectedClass = useMemo(
    () => state.classes.find((c) => c.id === selectedClassId) ?? state.classes[0] ?? null,
    [state.classes, selectedClassId]
  );

  const [selectedSectionId, setSelectedSectionId] = useState<string>(
    selectedClass?.sections[0]?.id ?? ''
  );
  const selectedSection = useMemo(
    () =>
      selectedClass?.sections.find((s) => s.id === selectedSectionId) ??
      selectedClass?.sections[0] ??
      null,
    [selectedClass, selectedSectionId]
  );

  const [selectedTeacherId, setSelectedTeacherId] = useState<string>(
    state.teachers[0]?.id ?? ''
  );
  const selectedTeacher = useMemo(
    () =>
      state.teachers.find((t) => t.id === selectedTeacherId) ?? state.teachers[0] ?? null,
    [state.teachers, selectedTeacherId]
  );

  const generatedTimetable = state.generatedTimetable ?? null;

  // Use the generated schedule's own day/period layout when viewing saved results,
  // falling back to live settings before generation.
  const activeSettingsForGrid = useMemo(() => {
    if (!generatedTimetable) return state.settings;
    return {
      ...state.settings,
      workingDays: generatedTimetable.workingDays,
      periodsPerDay: generatedTimetable.periodsPerDay,
    };
  }, [generatedTimetable, state.settings]);

  const periodWindows = useMemo(
    () => computeDailyPeriodWindows(activeSettingsForGrid),
    [activeSettingsForGrid]
  );

  const subjectColorById = useMemo(() => {
    const map = new Map<string, string>();
    state.subjects.forEach((subject, idx) => {
      map.set(subject.id, SUBJECT_COLOR_PALETTE[idx % SUBJECT_COLOR_PALETTE.length]);
    });
    return map;
  }, [state.subjects]);

  const subjectById = useMemo(
    () => new Map(state.subjects.map((s) => [s.id, s])),
    [state.subjects]
  );
  const teacherById = useMemo(
    () => new Map(state.teachers.map((t) => [t.id, t])),
    [state.teachers]
  );
  const classById = useMemo(
    () => new Map(state.classes.map((c) => [c.id, c])),
    [state.classes]
  );

  // Detect if settings, teachers, subjects, classes, or assignments changed since last solve
  const isScheduleOutOfDate = useMemo(() => {
    if (!generatedTimetable) return false;
    const genTime = new Date(generatedTimetable.generatedAt).getTime();
    if (Number.isNaN(genTime)) return false;

    const latestChange = Math.max(
      new Date(state.settings.updatedAt).getTime() || 0,
      ...state.teachers.map((t) => new Date(t.updatedAt).getTime() || 0),
      ...state.subjects.map((s) => new Date(s.updatedAt).getTime() || 0),
      ...state.classes.map((c) => new Date(c.updatedAt).getTime() || 0),
      ...state.assignments.map((a) => new Date(a.updatedAt).getTime() || 0)
    );

    if (latestChange > genTime + 1000) return true;
    const currentDays = state.settings.workingDays.join(',');
    const genDays = generatedTimetable.workingDays.join(',');
    return (
      currentDays !== genDays ||
      state.settings.periodsPerDay !== generatedTimetable.periodsPerDay
    );
  }, [generatedTimetable, state]);

  // Lookup maps derived strictly from the single master timetable slots[]
  const classSlotLookup = useMemo(() => {
    const map = new Map<string, TimetableSlot>();
    if (!generatedTimetable || !selectedClass || !selectedSection) return map;
    for (const slot of generatedTimetable.slots) {
      if (slot.classId === selectedClass.id && slot.sectionId === selectedSection.id) {
        map.set(`${slot.day}::${slot.period}`, slot);
      }
    }
    return map;
  }, [generatedTimetable, selectedClass, selectedSection]);

  const teacherSlotLookup = useMemo(() => {
    const map = new Map<string, TimetableSlot>();
    if (!generatedTimetable || !selectedTeacher) return map;
    for (const slot of generatedTimetable.slots) {
      if (slot.teacherId === selectedTeacher.id) {
        map.set(`${slot.day}::${slot.period}`, slot);
      }
    }
    return map;
  }, [generatedTimetable, selectedTeacher]);

  const toggleSectionKey = (key: string) => {
    setSelectedSectionKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]
    );
    setGenerationErrors([]);
  };

  const toggleWorkingDay = (day: DayOfWeek) => {
    const exists = state.settings.workingDays.includes(day);
    if (exists && state.settings.workingDays.length === 1) {
      notify('warning', 'At least one working day is required.');
      return;
    }
    const nextDays = exists
      ? state.settings.workingDays.filter((d) => d !== day)
      : ALL_DAYS.filter((d) => [...state.settings.workingDays, day].includes(d));
    actions.updateSettings({
      ...state.settings,
      workingDays: nextDays,
    });
  };

  const handlePeriodsChange = (val: number) => {
    const clamped = Math.max(4, Math.min(12, val || 8));
    actions.updateSettings({
      ...state.settings,
      periodsPerDay: clamped,
      lunchBreakAfterPeriod: Math.min(state.settings.lunchBreakAfterPeriod, clamped - 1),
    });
  };

  const includedAssignments = useMemo(() => {
    const set = new Set(selectedSectionKeys);
    return state.assignments.filter((a) => set.has(`${a.classId}::${a.sectionId}`));
  }, [state.assignments, selectedSectionKeys]);

  const handleGenerateTimetable = async () => {
    if (isGenerating) return;

    setGenerationErrors([]);
    setGenerationWarnings([]);
    setGenerationMessage(null);

    if (selectedSectionKeys.length === 0) {
      const issue: TimetableValidationIssue = {
        id: 'ui-no-sections',
        severity: 'error',
        category: 'Generation Scope',
        title: 'No class sections selected',
        detail: 'Select at least one class section before generating a timetable.',
        targetSection: 'timetable',
      };
      setGenerationErrors([issue]);
      setGenerationMessage({ type: 'error', text: issue.detail });
      notify('warning', 'Select at least one class section to generate.');
      return;
    }

    setIsGenerating(true);
    try {
      const result = await generateTimetableRemote({
        academicYear: state.settings.academicYear,
        weekId: selectedWeek?.id,
        weekLabel: selectedWeek?.label,
        selectedSectionKeys,
        settings: state.settings,
        teachers: state.teachers,
        subjects: state.subjects,
        classes: state.classes,
        assignments: state.assignments,
      });

      setGenerationWarnings(result.warnings ?? []);

      if (result.status === 'infeasible' || !result.timetable) {
        setGenerationErrors(result.errors ?? []);
        setGenerationMessage({
          type: 'error',
          text:
            result.message ||
            'Unable to generate a conflict-free timetable with the current constraints.',
        });
        notify('error', 'Timetable generation failed', result.message);
        return;
      }

      actions.saveGeneratedTimetable(result.timetable);
      setGenerationErrors([]);
      setGenerationMessage({
        type: 'success',
        text: result.message,
      });
      notify(
        'success',
        'Timetable generated & verified',
        `${result.timetable.metrics.totalSlotsScheduled} periods scheduled in ${result.timetable.metrics.solverDurationMs} ms with 0 conflicts.`
      );
    } catch (error) {
      const text =
        error instanceof Error
          ? error.message
          : 'Failed to reach the timetable scheduling backend.';
      setGenerationErrors([
        {
          id: 'api-error',
          severity: 'error',
          category: 'Backend Error',
          title: 'Scheduling request failed',
          detail: text,
          targetSection: 'timetable',
        },
      ]);
      setGenerationMessage({ type: 'error', text });
      notify('error', 'Timetable generation error', text);
    } finally {
      setIsGenerating(false);
    }
  };

  const handleClearSchedule = () => {
    actions.clearGeneratedTimetable();
    setGenerationMessage(null);
    setGenerationErrors([]);
    setGenerationWarnings([]);
  };

  const exportContext = useMemo(() => {
    if (!generatedTimetable) return null;
    return {
      timetable: generatedTimetable,
      settings: state.settings,
      teachers: state.teachers,
      subjects: state.subjects,
      classes: state.classes,
    };
  }, [generatedTimetable, state.settings, state.teachers, state.subjects, state.classes]);

  const handleExportMasterPdf = () => {
    if (!exportContext) return;
    downloadMasterTimetablePdf(exportContext);
    notify('success', 'Master PDF downloaded');
  };

  const handleExportClassPdf = () => {
    if (!exportContext || !selectedClass || !selectedSection) {
      notify('warning', 'Select a class and section first.');
      return;
    }
    downloadClassTimetablePdf(selectedClass, selectedSection, exportContext);
    notify(
      'success',
      'Class PDF downloaded',
      `${selectedClass.name} – Section ${selectedSection.name}`
    );
  };

  const handleExportTeacherPdf = () => {
    if (!exportContext || !selectedTeacher) {
      notify('warning', 'Select a teacher first.');
      return;
    }
    downloadTeacherTimetablePdf(selectedTeacher, exportContext);
    notify('success', 'Teacher PDF downloaded', selectedTeacher.name);
  };

  const handleExportBulkZip = async () => {
    if (!exportContext || isExportingZip) return;
    setIsExportingZip(true);
    try {
      await downloadBulkTimetablesZip(exportContext);
      notify(
        'success',
        'Bulk PDF ZIP downloaded',
        'Includes Master, all class-wise, and all teacher-wise PDFs.'
      );
    } catch (error) {
      notify(
        'error',
        'Bulk export failed',
        error instanceof Error ? error.message : 'Unable to create ZIP archive.'
      );
    } finally {
      setIsExportingZip(false);
    }
  };

  const currentContextTitle =
    activeTab === 'class-wise'
      ? selectedClass && selectedSection
        ? `${selectedClass.name} – Section ${selectedSection.name}`
        : 'Class-wise Weekly Timetable'
      : selectedTeacher
        ? `${selectedTeacher.name} (${selectedTeacher.teacherCode})`
        : 'Teacher-wise Weekly Timetable';

  const contextAssignmentCount = useMemo(() => {
    if (activeTab === 'class-wise' && selectedClass && selectedSection) {
      return state.assignments.filter(
        (a) => a.classId === selectedClass.id && a.sectionId === selectedSection.id
      ).length;
    }
    if (activeTab === 'teacher-wise' && selectedTeacher) {
      return state.assignments.filter((a) => a.teacherId === selectedTeacher.id).length;
    }
    return 0;
  }, [activeTab, selectedClass, selectedSection, selectedTeacher, state.assignments]);

  const contextScheduledPeriods =
    activeTab === 'class-wise' ? classSlotLookup.size : teacherSlotLookup.size;

  const teachersWithBlocks = state.teachers.filter(
    (t) => t.unavailableDays.length > 0 || t.availabilityOverrides.length > 0
  ).length;

  const isTeacherSlotUnavailable = (day: DayOfWeek, period: number): boolean => {
    if (!selectedTeacher) return false;
    if (selectedTeacher.unavailableDays.includes(day)) return true;
    return selectedTeacher.availabilityOverrides.some(
      (o) => o.day === day && o.period === period && o.status === 'unavailable'
    );
  };

  const displayedWarnings =
    generationWarnings.length > 0
      ? generationWarnings
      : generatedTimetable?.warnings ?? [];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Timetable Generator"
        description="Configure target classes, sections, working days, and daily periods, then run the constraint-based scheduling engine to generate conflict-free class-wise and teacher-wise weekly timetables."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {generatedTimetable && (
              <Button
                variant="outline"
                size="sm"
                leftIcon={<Trash2 className="h-3.5 w-3.5" />}
                onClick={handleClearSchedule}
                disabled={isGenerating}
              >
                Clear Schedule
              </Button>
            )}
            <Button
              variant="gradient"
              disabled={isGenerating}
              leftIcon={
                isGenerating ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : generatedTimetable ? (
                  <RotateCcw className="h-4 w-4" />
                ) : (
                  <Play className="h-4 w-4" />
                )
              }
              onClick={handleGenerateTimetable}
            >
              {isGenerating
                ? 'Generating...'
                : generatedTimetable
                  ? 'Regenerate Timetable'
                  : 'Generate Timetable'}
            </Button>
          </div>
        }
      />

      {/* Out-of-date schedule notice */}
      {isScheduleOutOfDate && generatedTimetable && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-amber-50 border border-amber-200 px-5 py-3.5 text-sm text-amber-950">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-4 w-4 text-amber-600 mt-0.5 shrink-0" />
            <p className="text-xs sm:text-sm leading-relaxed">
              School settings, teachers, subjects, or assignments changed after the last
              timetable was generated. Regenerate to keep both views synchronized.
            </p>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={handleGenerateTimetable}
            disabled={isGenerating}
            className="shrink-0"
          >
            Regenerate Now
          </Button>
        </div>
      )}

      {/* Generation Feedback Banner (errors or success) */}
      {generationMessage && (
        <div
          className={`rounded-2xl border px-5 py-4 text-sm space-y-3 ${
            generationMessage.type === 'success'
              ? 'bg-teal-50/80 border-teal-200 text-teal-950'
              : 'bg-rose-50/90 border-rose-200 text-rose-950'
          }`}
        >
          <div className="flex items-start gap-2.5">
            {generationMessage.type === 'success' ? (
              <CheckCircle2 className="h-4 w-4 text-teal-600 mt-0.5 shrink-0" />
            ) : (
              <AlertCircle className="h-4 w-4 text-rose-600 mt-0.5 shrink-0" />
            )}
            <div className="space-y-1 flex-1">
              <p className="font-semibold">
                {generationMessage.type === 'success'
                  ? 'Master timetable generated and verified'
                  : 'Timetable generation blocked by constraint errors'}
              </p>
              <p className="text-xs opacity-90 leading-relaxed">
                {generationMessage.text}
              </p>
            </div>
          </div>

          {generationErrors.length > 0 && (
            <ul className="space-y-2 pl-6">
              {generationErrors.map((err) => (
                <li
                  key={err.id}
                  className="text-xs bg-white/80 border border-rose-200/80 rounded-xl p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <p className="font-semibold text-rose-900">
                      {err.category}: {err.title}
                    </p>
                    <p className="text-rose-800/85 mt-0.5">{err.detail}</p>
                  </div>
                  {err.targetSection !== 'timetable' && (
                    <button
                      type="button"
                      onClick={() => onNavigate(err.targetSection)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-700 hover:text-indigo-900 shrink-0 cursor-pointer"
                    >
                      Fix in {err.targetSection}
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Generator Configuration Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section className="lg:col-span-8 bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
          <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold text-slate-900">
                Generation Scope & Schedule Rules
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Choose sections to include and confirm working week parameters
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedSectionKeys(allSectionKeys)}
                className="text-xs font-medium text-indigo-700 hover:underline cursor-pointer"
              >
                Select all
              </button>
              <span className="text-slate-300">·</span>
              <button
                type="button"
                onClick={() => setSelectedSectionKeys([])}
                className="text-xs font-medium text-slate-500 hover:text-slate-900 cursor-pointer"
              >
                Clear
              </button>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-6">
            {/* Target Classes & Sections */}
            <div className="space-y-2.5">
              <p className="text-xs font-semibold text-slate-500">
                Classes & Sections ({selectedSectionKeys.length} / {allSectionKeys.length}{' '}
                selected)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {state.classes.map((cls) => (
                  <div
                    key={cls.id}
                    className="p-3.5 rounded-xl border border-slate-200/80 bg-slate-50/40 space-y-2"
                  >
                    <p className="text-xs font-semibold text-slate-900">{cls.name}</p>
                    <div className="flex flex-wrap gap-1.5">
                      {cls.sections.map((sec) => {
                        const key = `${cls.id}::${sec.id}`;
                        const active = selectedSectionKeys.includes(key);
                        return (
                          <label
                            key={sec.id}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                              active
                                ? 'bg-teal-50 border-teal-500 text-teal-900'
                                : 'bg-white border-slate-200 text-slate-600'
                            }`}
                          >
                            <input
                              type="checkbox"
                              checked={active}
                              onChange={() => toggleSectionKey(key)}
                              className="accent-teal-600"
                            />
                            Section {sec.name}
                          </label>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Working Days & Daily Periods */}
            <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pt-4 border-t border-slate-100">
              <div className="md:col-span-8 space-y-2">
                <p className="text-xs font-semibold text-slate-500">Working Days</p>
                <div className="flex flex-wrap gap-1.5">
                  {ALL_DAYS.map((day) => {
                    const active = state.settings.workingDays.includes(day);
                    return (
                      <button
                        key={day}
                        type="button"
                        onClick={() => toggleWorkingDay(day)}
                        className={`h-9 px-3 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                          active
                            ? 'bg-indigo-600 border-indigo-600 text-white'
                            : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                        }`}
                      >
                        {day.slice(0, 3)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="md:col-span-4 space-y-2">
                <label
                  htmlFor="gen-periods-day"
                  className="block text-xs font-semibold text-slate-500"
                >
                  Periods per Day
                </label>
                <Input
                  id="gen-periods-day"
                  type="number"
                  min={4}
                  max={12}
                  value={state.settings.periodsPerDay}
                  onChange={(e) => handlePeriodsChange(Number(e.target.value))}
                  className="tabular-nums"
                />
              </div>
            </div>

            {/* Quick Summaries */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-4 border-t border-slate-100">
              <button
                type="button"
                onClick={() => onNavigate('assignments')}
                className="text-left p-3.5 rounded-xl bg-blue-50/60 border border-blue-100 hover:border-blue-200 cursor-pointer"
              >
                <p className="text-xs text-blue-700 font-medium">Selected Assignments</p>
                <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                  {includedAssignments.length}
                </p>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('teachers')}
                className="text-left p-3.5 rounded-xl bg-purple-50/60 border border-purple-100 hover:border-purple-200 cursor-pointer"
              >
                <p className="text-xs text-purple-700 font-medium">
                  Availability Constraints
                </p>
                <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                  {teachersWithBlocks} teachers
                </p>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('subjects')}
                className="text-left p-3.5 rounded-xl bg-teal-50/60 border border-teal-100 hover:border-teal-200 cursor-pointer"
              >
                <p className="text-xs text-teal-700 font-medium">Weekly Requirement</p>
                <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
                  {includedAssignments.reduce(
                    (sum, a) => sum + a.requiredWeeklyPeriods,
                    0
                  )}{' '}
                  periods
                </p>
              </button>
            </div>
          </div>
        </section>

        {/* Validation & Generation Status Panel */}
        <section className="lg:col-span-4 bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-100 flex items-baseline justify-between">
            <h2 className="text-base font-semibold text-slate-900">
              Generation Status
            </h2>
            <span className="font-mono text-xs font-semibold text-indigo-700 tabular-nums">
              {metrics.passedReadinessCount}/{metrics.readinessItems.length}
            </span>
          </div>

          {generatedTimetable && (
            <div className="mx-4 mt-4 p-3.5 rounded-xl bg-teal-50/70 border border-teal-200 space-y-2 text-xs text-teal-950">
              <div className="flex items-center gap-1.5 font-semibold text-teal-800">
                <ShieldCheck className="h-4 w-4 text-teal-600 shrink-0" />
                <span>Verified Master Schedule</span>
              </div>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px] tabular-nums">
                <span className="text-teal-800/80">Periods placed</span>
                <span className="font-mono font-semibold text-right">
                  {generatedTimetable.metrics.totalSlotsScheduled}/
                  {generatedTimetable.metrics.totalRequiredPeriods}
                </span>
                <span className="text-teal-800/80">Teacher conflicts</span>
                <span className="font-mono font-semibold text-right">
                  {generatedTimetable.metrics.teacherConflicts}
                </span>
                <span className="text-teal-800/80">Section conflicts</span>
                <span className="font-mono font-semibold text-right">
                  {generatedTimetable.metrics.sectionConflicts}
                </span>
                <span className="text-teal-800/80">Subject spread</span>
                <span className="font-mono font-semibold text-right">
                  {generatedTimetable.metrics.subjectSpreadScore}%
                </span>
                <span className="text-teal-800/80">Daily balance</span>
                <span className="font-mono font-semibold text-right">
                  {generatedTimetable.metrics.dailyBalanceScore}%
                </span>
                <span className="text-teal-800/80">Teacher idle gaps</span>
                <span className="font-mono font-semibold text-right">
                  {generatedTimetable.metrics.totalTeacherIdleGaps}
                </span>
                <span className="text-teal-800/80">Max consecutive</span>
                <span className="font-mono font-semibold text-right">
                  {generatedTimetable.metrics.maxConsecutivePeriodsObserved}/
                  {generatedTimetable.metrics.maxConsecutiveLimit}
                </span>
                <span className="text-teal-800/80">Solver time</span>
                <span className="font-mono font-semibold text-right">
                  {generatedTimetable.metrics.solverDurationMs} ms
                </span>
              </div>
              <p className="text-[10px] text-teal-800/70 pt-0.5">
                Generated {new Date(generatedTimetable.generatedAt).toLocaleString()}
              </p>
            </div>
          )}

          {displayedWarnings.length > 0 && (
            <div className="mx-4 mt-3 p-3 rounded-xl bg-amber-50/80 border border-amber-200/80 space-y-1 text-[11px] text-amber-900">
              <p className="font-semibold flex items-center gap-1.5">
                <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0" />
                {displayedWarnings.length} Warning(s)
              </p>
              <ul className="space-y-1 pl-5 list-disc">
                {displayedWarnings.slice(0, 4).map((w) => (
                  <li key={w.id}>{w.title}</li>
                ))}
              </ul>
            </div>
          )}

          <ul className="divide-y divide-slate-100 mt-2">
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
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-xs font-semibold text-slate-900">{item.label}</p>
                      <span
                        className={`text-[11px] font-mono tabular-nums shrink-0 ${
                          item.passed ? 'text-teal-700' : 'text-amber-700'
                        }`}
                      >
                        {item.metricLabel}
                      </span>
                    </div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Views & Filters */}
      <div className="flex flex-col gap-4">
        <div
          className="inline-flex items-center p-1 bg-white border border-slate-200/80 rounded-xl self-start shadow-xs"
          role="tablist"
          aria-label="Timetable views"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'class-wise'}
            onClick={() => setActiveTab('class-wise')}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'class-wise'
                ? 'brand-gradient text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Class-wise Weekly Timetable
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'teacher-wise'}
            onClick={() => setActiveTab('teacher-wise')}
            className={`px-4 py-2 text-sm font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
              activeTab === 'teacher-wise'
                ? 'brand-gradient text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            Teacher-wise Weekly Timetable
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 bg-white border border-slate-200/80 rounded-2xl p-4">
          <div className="space-y-1">
            <label htmlFor="tt-class" className="block text-xs font-medium text-slate-500">
              Class
            </label>
            <Select
              id="tt-class"
              value={selectedClass?.id ?? ''}
              onChange={(e) => {
                const nextId = e.target.value;
                setSelectedClassId(nextId);
                const nextCls = state.classes.find((c) => c.id === nextId);
                setSelectedSectionId(nextCls?.sections[0]?.id ?? '');
                setActiveTab('class-wise');
              }}
            >
              {state.classes.map((cls) => (
                <option key={cls.id} value={cls.id}>
                  {cls.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1">
            <label htmlFor="tt-section" className="block text-xs font-medium text-slate-500">
              Section
            </label>
            <Select
              id="tt-section"
              value={selectedSection?.id ?? ''}
              onChange={(e) => {
                setSelectedSectionId(e.target.value);
                setActiveTab('class-wise');
              }}
              disabled={!selectedClass || selectedClass.sections.length === 0}
            >
              {(selectedClass?.sections ?? []).map((sec) => (
                <option key={sec.id} value={sec.id}>
                  Section {sec.name}
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1">
            <label htmlFor="tt-teacher" className="block text-xs font-medium text-slate-500">
              Teacher
            </label>
            <Select
              id="tt-teacher"
              value={selectedTeacher?.id ?? ''}
              onChange={(e) => {
                setSelectedTeacherId(e.target.value);
                setActiveTab('teacher-wise');
              }}
            >
              {state.teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.teacherCode})
                </option>
              ))}
            </Select>
          </div>

          <div className="space-y-1">
            <label htmlFor="tt-week" className="block text-xs font-medium text-slate-500">
              Week
            </label>
            <Select
              id="tt-week"
              value={selectedWeekId}
              onChange={(e) => setSelectedWeekId(e.target.value)}
            >
              {weekOptions.map((week) => (
                <option key={week.id} value={week.id}>
                  {week.label}
                </option>
              ))}
            </Select>
          </div>
        </div>
      </div>

      {/* Timetable Grid */}
      <section className="bg-white border border-slate-200/80 rounded-2xl overflow-hidden">
        <div className="px-5 sm:px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              {currentContextTitle}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {generatedTimetable?.weekLabel ?? selectedWeek?.dateRange} ·{' '}
              {activeSettingsForGrid.workingDays.length} days ·{' '}
              {activeSettingsForGrid.periodsPerDay} periods/day · {contextAssignmentCount}{' '}
              mapped assignment(s)
              {generatedTimetable
                ? activeTab === 'teacher-wise' && selectedTeacher
                  ? ` · ${contextScheduledPeriods} / ${selectedTeacher.maxWeeklyPeriods} weekly periods scheduled`
                  : ` · ${contextScheduledPeriods} period(s) scheduled`
                : ''}
            </p>
          </div>
          {generatedTimetable ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                leftIcon={<FileDown className="h-3.5 w-3.5" />}
                onClick={handleExportMasterPdf}
              >
                Master PDF
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!selectedClass || !selectedSection}
                leftIcon={<FileDown className="h-3.5 w-3.5" />}
                onClick={handleExportClassPdf}
              >
                Class PDF
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!selectedTeacher}
                leftIcon={<FileDown className="h-3.5 w-3.5" />}
                onClick={handleExportTeacherPdf}
              >
                Teacher PDF
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={isExportingZip}
                leftIcon={
                  isExportingZip ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <FileArchive className="h-3.5 w-3.5" />
                  )
                }
                onClick={() => void handleExportBulkZip()}
              >
                {isExportingZip ? 'Preparing ZIP…' : 'Bulk ZIP'}
              </Button>
            </div>
          ) : (
            <span className="text-xs font-medium text-slate-500">
              Ready to generate
            </span>
          )}
        </div>

        {!generatedTimetable && (
          <div className="px-6 py-10 border-b border-slate-100 brand-gradient-soft text-center flex flex-col items-center">
            <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-white border border-indigo-100 text-indigo-600 shadow-xs">
              <CalendarRange className="h-5 w-5" />
            </div>
            <h3 className="text-base font-semibold text-slate-900">
              Weekly timetable preview is empty
            </h3>
            <p className="mt-1.5 max-w-lg text-sm text-slate-600 leading-relaxed">
              Click <strong>Generate Timetable</strong> above to run the constraint solver
              and populate both Class-wise and Teacher-wise views for{' '}
              {currentContextTitle}.
            </p>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[820px]">
            <thead>
              <tr className="border-b border-slate-200 bg-white">
                <th className="py-3 px-4 text-xs font-medium text-slate-500 w-32">Day</th>
                {periodWindows.map((win) => (
                  <th
                    key={win.periodNumber}
                    className={`py-2.5 px-2.5 text-center border-l border-slate-100 ${
                      win.isAfterLunch ? 'border-l-2 border-l-indigo-200/70' : ''
                    }`}
                  >
                    <p className="font-mono text-xs font-semibold text-slate-800 tabular-nums">
                      P{win.periodNumber}
                    </p>
                    <p className="font-mono text-[11px] text-slate-400 tabular-nums mt-0.5">
                      {win.startLabel}–{win.endLabel}
                    </p>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {activeSettingsForGrid.workingDays.map((day) => (
                <tr key={day}>
                  <td className="py-3 px-4 text-sm font-medium text-slate-700 whitespace-nowrap bg-slate-50/40 align-middle">
                    {day}
                  </td>
                  {periodWindows.map((win) => {
                    const key = `${day}::${win.periodNumber}`;
                    const slot =
                      activeTab === 'class-wise'
                        ? classSlotLookup.get(key)
                        : teacherSlotLookup.get(key);
                    const unavailable =
                      activeTab === 'teacher-wise' &&
                      isTeacherSlotUnavailable(day, win.periodNumber);

                    if (!slot) {
                      return (
                        <td
                          key={win.periodNumber}
                          className={`py-3 px-2 text-center border-l border-slate-100 text-[11px] align-middle ${
                            unavailable
                              ? 'bg-slate-100/80 text-slate-500 font-medium'
                              : 'text-slate-300'
                          } ${win.isAfterLunch ? 'border-l-2 border-l-indigo-200/70' : ''}`}
                        >
                          {unavailable ? 'Unavail' : generatedTimetable ? 'Free' : '—'}
                        </td>
                      );
                    }

                    const subject = subjectById.get(slot.subjectId);
                    const teacher = teacherById.get(slot.teacherId);
                    const cls = classById.get(slot.classId);
                    const sec = cls?.sections.find((s) => s.id === slot.sectionId);
                    const colorClass =
                      subjectColorById.get(slot.subjectId) ??
                      'bg-indigo-50 border-indigo-200 text-indigo-950';

                    return (
                      <td
                        key={win.periodNumber}
                        className={`p-1.5 border-l border-slate-100 align-top ${
                          win.isAfterLunch ? 'border-l-2 border-l-indigo-200/70' : ''
                        }`}
                      >
                        <div
                          className={`rounded-xl border px-2.5 py-2 text-left min-h-[68px] flex flex-col justify-between gap-1 ${colorClass}`}
                        >
                          <div>
                            <p className="text-[11px] font-semibold leading-snug line-clamp-2">
                              {subject?.name ?? 'Subject'}
                            </p>
                            <p className="font-mono text-[10px] opacity-70">
                              {subject?.code ?? ''}
                              {subject?.requiresLab ? ' · Lab' : ''}
                            </p>
                          </div>
                          {activeTab === 'class-wise' ? (
                            <p className="text-[10px] font-medium opacity-85 leading-tight truncate">
                              {teacher?.name ?? 'Teacher'}
                            </p>
                          ) : (
                            <p className="text-[10px] font-medium opacity-85 leading-tight truncate">
                              {cls?.name ?? 'Class'} – {sec?.name ?? '?'}
                              {slot.roomNumber ? ` · ${slot.roomNumber}` : ''}
                            </p>
                          )}
                        </div>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
