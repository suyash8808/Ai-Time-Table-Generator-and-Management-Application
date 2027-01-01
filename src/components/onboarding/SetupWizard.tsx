import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Layers,
  Loader2,
  LogOut,
  Plus,
  Trash2,
  Upload,
  Users,
} from 'lucide-react';
import {
  ALL_DAYS,
  DayOfWeek,
  SchoolClass,
  SchoolSettings,
  Subject,
  SubjectDepartment,
  Teacher,
} from '@/src/types';
import { createDefaultSettings } from '@/src/data/seedData';
import {
  completeSetupWizardDocs,
  createClassDoc,
  createSubjectDoc,
  createTeacherDoc,
} from '@/src/services/storage/firestoreRepository';
import { generateId } from '@/src/utils/formatters';
import { Button } from '@/src/components/ui/Button';
import { FormField, Input, Select } from '@/src/components/ui/FormControls';

const SUBJECT_DEPARTMENTS: SubjectDepartment[] = [
  'Mathematics',
  'Sciences',
  'Languages',
  'Social Studies',
  'Computer Science',
  'Arts & Humanities',
  'Physical Education',
  'Commerce',
];

const STEPS = [
  { id: 1, title: 'School Information', icon: Building2, optional: false },
  { id: 2, title: 'Academic Year', icon: CalendarDays, optional: false },
  { id: 3, title: 'Classes & Sections', icon: Layers, optional: true },
  { id: 4, title: 'Teachers', icon: Users, optional: true },
  { id: 5, title: 'Subjects', icon: BookOpen, optional: true },
  { id: 6, title: 'Working Days & Periods', icon: Clock, optional: false },
] as const;

interface SetupWizardProps {
  uid: string;
  workspaceId: string;
  adminEmail: string;
  adminName: string;
  initialSettings?: Partial<SchoolSettings>;
  onComplete: (schoolName: string, academicYear: string) => void;
  onSignOut: () => void;
}

export function SetupWizard({
  uid,
  workspaceId,
  adminEmail,
  adminName,
  initialSettings,
  onComplete,
  onSignOut,
}: SetupWizardProps) {
  const defaults = createDefaultSettings();
  const [step, setStep] = useState(1);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Step 1: School info
  const [schoolName, setSchoolName] = useState(initialSettings?.schoolName ?? '');
  const [schoolAddress, setSchoolAddress] = useState(initialSettings?.schoolAddress ?? '');
  const [schoolPhone, setSchoolPhone] = useState(initialSettings?.schoolPhone ?? '');
  const [principalName, setPrincipalName] = useState(initialSettings?.principalName ?? '');
  const [logoDataUrl, setLogoDataUrl] = useState<string | undefined>(
    initialSettings?.logoDataUrl
  );

  // Step 2: Academic Year
  const [academicYear, setAcademicYear] = useState(
    initialSettings?.academicYear || defaults.academicYear
  );

  // Step 3: Optional Classes & Sections
  const [draftClasses, setDraftClasses] = useState<
    Array<{ id: string; name: string; numericLevel: number; sectionsCsv: string }>
  >([]);
  const [clsName, setClsName] = useState('');
  const [clsLevel, setClsLevel] = useState(9);
  const [clsSections, setClsSections] = useState('A, B');

  // Step 4: Optional Teachers
  const [draftTeachers, setDraftTeachers] = useState<
    Array<{
      id: string;
      teacherCode: string;
      name: string;
      department: string;
      maxWeeklyPeriods: number;
    }>
  >([]);
  const [tchCode, setTchCode] = useState('');
  const [tchName, setTchName] = useState('');
  const [tchDept, setTchDept] = useState('Mathematics');
  const [tchMax, setTchMax] = useState(24);

  // Step 5: Optional Subjects
  const [draftSubjects, setDraftSubjects] = useState<
    Array<{
      id: string;
      code: string;
      name: string;
      department: SubjectDepartment;
      defaultWeeklyPeriods: number;
      requiresLab: boolean;
    }>
  >([]);
  const [subCode, setSubCode] = useState('');
  const [subName, setSubName] = useState('');
  const [subDept, setSubDept] = useState<SubjectDepartment>('Mathematics');
  const [subPeriods, setSubPeriods] = useState(5);
  const [subLab, setSubLab] = useState(false);

  // Step 6: Schedule policy
  const [workingDays, setWorkingDays] = useState<DayOfWeek[]>(
    initialSettings?.workingDays?.length
      ? initialSettings.workingDays
      : defaults.workingDays
  );
  const [periodsPerDay, setPeriodsPerDay] = useState(
    initialSettings?.periodsPerDay ?? defaults.periodsPerDay
  );
  const [periodDurationMinutes, setPeriodDurationMinutes] = useState(
    initialSettings?.periodDurationMinutes ?? defaults.periodDurationMinutes
  );
  const [schoolStartTime, setSchoolStartTime] = useState(
    initialSettings?.schoolStartTime ?? defaults.schoolStartTime
  );
  const [lunchBreakAfterPeriod, setLunchBreakAfterPeriod] = useState(
    initialSettings?.lunchBreakAfterPeriod ?? defaults.lunchBreakAfterPeriod
  );
  const [lunchDurationMinutes, setLunchDurationMinutes] = useState(
    initialSettings?.lunchDurationMinutes ?? defaults.lunchDurationMinutes
  );
  const [maxConsecutive, setMaxConsecutive] = useState(
    initialSettings?.maxConsecutivePeriodsPerTeacher ??
      defaults.maxConsecutivePeriodsPerTeacher
  );

  const handleLogoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setErrorMsg('Please select a PNG, JPG, or WebP image file for the school logo.');
      return;
    }
    if (file.size > 100 * 1024) {
      setErrorMsg('Please choose a school logo smaller than 100 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.length <= 150000) {
        setLogoDataUrl(reader.result);
        setErrorMsg(null);
      } else {
        setErrorMsg('Logo image is too large. Please use a smaller image.');
      }
    };
    reader.readAsDataURL(file);
  };

  const toggleDay = (day: DayOfWeek) => {
    setWorkingDays((prev) => {
      const exists = prev.includes(day);
      const next = exists ? prev.filter((d) => d !== day) : [...prev, day];
      return ALL_DAYS.filter((d) => next.includes(d));
    });
  };

  const addDraftClass = () => {
    const name = clsName.trim();
    if (!name) return;
    setDraftClasses((prev) => [
      ...prev,
      {
        id: generateId('cls'),
        name,
        numericLevel: Math.max(1, Math.min(16, Number(clsLevel) || 1)),
        sectionsCsv: clsSections.trim() || 'A',
      },
    ]);
    setClsName('');
    setClsLevel((prev) => Math.min(16, prev + 1));
  };

  const addDraftTeacher = () => {
    const name = tchName.trim();
    const code = (tchCode.trim() || `T-${draftTeachers.length + 101}`).toUpperCase();
    if (!name) return;
    setDraftTeachers((prev) => [
      ...prev,
      {
        id: generateId('tch'),
        teacherCode: code,
        name,
        department: tchDept.trim() || 'General',
        maxWeeklyPeriods: Math.max(1, Math.min(48, Number(tchMax) || 24)),
      },
    ]);
    setTchCode('');
    setTchName('');
  };

  const addDraftSubject = () => {
    const name = subName.trim();
    const code = (subCode.trim() || `SUB-${draftSubjects.length + 101}`).toUpperCase();
    if (!name) return;
    setDraftSubjects((prev) => [
      ...prev,
      {
        id: generateId('sub'),
        code,
        name,
        department: subDept,
        defaultWeeklyPeriods: Math.max(1, Math.min(15, Number(subPeriods) || 4)),
        requiresLab: subLab,
      },
    ]);
    setSubCode('');
    setSubName('');
    setSubLab(false);
  };

  const persistAndFinish = async (skipOptionalValidation = false) => {
    setErrorMsg(null);
    const trimmedSchool = schoolName.trim();
    const trimmedYear = academicYear.trim() || defaults.academicYear;

    if (!skipOptionalValidation && workingDays.length === 0) {
      setErrorMsg('Please select at least one working day.');
      return;
    }

    setSaving(true);
    try {
      const nowIso = new Date().toISOString();

      // Save optional classes, subjects, and teachers created inside wizard
      const createdClassIds: string[] = [];
      for (const c of draftClasses) {
        const sectionNames = c.sectionsCsv
          .split(',')
          .map((s) => s.trim().toUpperCase())
          .filter(Boolean);
        const sections = (sectionNames.length > 0 ? sectionNames : ['A']).map(
          (secName, idx) => ({
            id: generateId('sec'),
            name: secName,
            roomNumber: `R-${c.numericLevel}0${idx + 1}`,
            capacity: 35,
          })
        );
        const classDoc: SchoolClass = {
          id: c.id,
          name: c.name,
          numericLevel: c.numericLevel,
          sections,
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        createdClassIds.push(classDoc.id);
        await createClassDoc(uid, workspaceId, classDoc);
      }

      const createdSubjectIds: string[] = [];
      for (const s of draftSubjects) {
        const subjectDoc: Subject = {
          id: s.id,
          code: s.code,
          name: s.name,
          department: s.department,
          defaultWeeklyPeriods: s.defaultWeeklyPeriods,
          requiresLab: s.requiresLab,
          status: 'active',
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        createdSubjectIds.push(subjectDoc.id);
        await createSubjectDoc(uid, workspaceId, subjectDoc);
      }

      for (const t of draftTeachers) {
        const teacherDoc: Teacher = {
          id: t.id,
          teacherCode: t.teacherCode,
          name: t.name,
          department: t.department,
          qualifications: [],
          specializations: [],
          eligibleSubjectIds: createdSubjectIds,
          eligibleClassIds: createdClassIds,
          maxWeeklyPeriods: t.maxWeeklyPeriods,
          unavailableDays: [],
          availabilityOverrides: [],
          status: 'active',
          createdAt: nowIso,
          updatedAt: nowIso,
        };
        await createTeacherDoc(uid, workspaceId, teacherDoc);
      }

      const finalPeriods = Math.max(4, Math.min(12, periodsPerDay || 8));
      const finalSettings: Omit<SchoolSettings, 'updatedAt'> = {
        schoolName: trimmedSchool || 'My School',
        academicYear: trimmedYear,
        schoolAddress: schoolAddress.trim() || undefined,
        schoolPhone: schoolPhone.trim() || undefined,
        principalName: principalName.trim() || undefined,
        logoDataUrl,
        workingDays: workingDays.length > 0 ? workingDays : defaults.workingDays,
        periodsPerDay: finalPeriods,
        periodDurationMinutes: Math.max(25, Math.min(90, periodDurationMinutes || 45)),
        schoolStartTime: schoolStartTime || '08:00',
        lunchBreakAfterPeriod: Math.max(
          1,
          Math.min(finalPeriods - 1, lunchBreakAfterPeriod || 4)
        ),
        lunchDurationMinutes: Math.max(15, Math.min(90, lunchDurationMinutes || 35)),
        maxConsecutivePeriodsPerTeacher: Math.max(
          1,
          Math.min(6, maxConsecutive || 3)
        ),
      };

      await completeSetupWizardDocs(uid, workspaceId, finalSettings);
      onComplete(finalSettings.schoolName, finalSettings.academicYear);
    } catch (error) {
      setErrorMsg(
        error instanceof Error
          ? error.message
          : 'Could not save workspace setup. Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleNext = () => {
    setErrorMsg(null);
    if (step === 1 && !schoolName.trim()) {
      setErrorMsg('Please enter your school name, or click Finish Setup Later.');
      return;
    }
    if (step === 2 && !academicYear.trim()) {
      setErrorMsg('Please enter the academic year (for example, 2026–2027).');
      return;
    }
    if (step < 6) setStep((s) => s + 1);
    else void persistAndFinish(false);
  };

  const currentStepMeta = STEPS[step - 1];

  return (
    <div className="min-h-screen bg-[#f4f6fb] py-8 px-4 sm:px-6 flex flex-col items-center">
      <div className="w-full max-w-4xl space-y-6">
        {/* Top Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-semibold text-indigo-600">
              First-Time Workspace Setup
            </p>
            <h1 className="font-display text-2xl font-bold text-slate-900 tracking-tight">
              Set up your school workspace
            </h1>
            <p className="text-xs text-slate-500 mt-0.5">
              Signed in as {adminName} ({adminEmail})
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              disabled={saving}
              onClick={() => void persistAndFinish(true)}
            >
              Finish Setup Later
            </Button>
            <Button
              variant="ghost"
              size="sm"
              leftIcon={<LogOut className="h-3.5 w-3.5" />}
              onClick={onSignOut}
              disabled={saving}
            >
              Sign Out
            </Button>
          </div>
        </div>

        {/* Step Indicator */}
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
          {STEPS.map((item) => {
            const Icon = item.icon;
            const completed = item.id < step;
            const active = item.id === step;
            return (
              <button
                key={item.id}
                type="button"
                disabled={saving}
                onClick={() => setStep(item.id)}
                className={`p-3 rounded-2xl border text-left transition-all cursor-pointer ${
                  active
                    ? 'bg-white border-indigo-400 shadow-sm ring-1 ring-indigo-200'
                    : completed
                      ? 'bg-teal-50/70 border-teal-200 text-teal-900'
                      : 'bg-white/60 border-slate-200 text-slate-500 hover:bg-white'
                }`}
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span
                    className={`flex h-6 w-6 items-center justify-center rounded-lg text-xs font-bold ${
                      active
                        ? 'brand-gradient text-white'
                        : completed
                          ? 'bg-teal-600 text-white'
                          : 'bg-slate-100 text-slate-500'
                    }`}
                  >
                    {completed ? <Check className="h-3.5 w-3.5" /> : item.id}
                  </span>
                  <Icon
                    className={`h-3.5 w-3.5 ${
                      active
                        ? 'text-indigo-600'
                        : completed
                          ? 'text-teal-600'
                          : 'text-slate-400'
                    }`}
                  />
                </div>
                <p className="text-[11px] font-semibold leading-tight text-slate-900">
                  {item.title}
                </p>
              </button>
            );
          })}
        </div>

        {/* Step Body Card */}
        <div className="bg-white border border-slate-200/80 rounded-3xl overflow-hidden shadow-sm">
          <div className="px-6 py-5 border-b border-slate-100 flex items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-slate-900">
                Step {step} of 6 · {currentStepMeta.title}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                {currentStepMeta.optional
                  ? 'Optional — you can add records now or skip and manage them anytime inside the dashboard.'
                  : 'You can always update these settings later.'}
              </p>
            </div>
          </div>

          <div className="p-6 space-y-5">
            {errorMsg && (
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-xs text-rose-900">
                {errorMsg}
              </div>
            )}

            {step === 1 && (
              <div className="space-y-4">
                <FormField label="School / Institution Name" htmlFor="wiz-school" required>
                  <Input
                    id="wiz-school"
                    value={schoolName}
                    onChange={(e) => setSchoolName(e.target.value)}
                    placeholder="Enter your school name"
                  />
                </FormField>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <FormField label="Principal / Head" htmlFor="wiz-principal" hint="Optional">
                    <Input
                      id="wiz-principal"
                      value={principalName}
                      onChange={(e) => setPrincipalName(e.target.value)}
                      placeholder="Full name"
                    />
                  </FormField>
                  <FormField label="School Phone" htmlFor="wiz-phone" hint="Optional">
                    <Input
                      id="wiz-phone"
                      value={schoolPhone}
                      onChange={(e) => setSchoolPhone(e.target.value)}
                      placeholder="Contact number"
                    />
                  </FormField>
                </div>
                <FormField label="School Address" htmlFor="wiz-address" hint="Optional">
                  <Input
                    id="wiz-address"
                    value={schoolAddress}
                    onChange={(e) => setSchoolAddress(e.target.value)}
                    placeholder="Street, city, postal code"
                  />
                </FormField>
                <div className="flex items-center gap-4 pt-1">
                  {logoDataUrl ? (
                    <img
                      src={logoDataUrl}
                      alt="School logo preview"
                      className="h-14 w-14 rounded-xl object-contain border border-slate-200 bg-slate-50 p-1"
                    />
                  ) : (
                    <div className="h-14 w-14 rounded-xl border border-dashed border-slate-300 bg-slate-50 flex items-center justify-center text-slate-400">
                      <Building2 className="h-5 w-5" />
                    </div>
                  )}
                  <div className="space-y-1">
                    <label className="inline-flex items-center gap-2 h-9 px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
                      <Upload className="h-3.5 w-3.5" />
                      <span>{logoDataUrl ? 'Change Logo' : 'Upload School Logo (Optional)'}</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleLogoUpload}
                        className="hidden"
                      />
                    </label>
                    <p className="text-[11px] text-slate-400">
                      Max 100 KB PNG/JPG/WebP. Appears on exported PDF timetables.
                    </p>
                  </div>
                  {logoDataUrl && (
                    <button
                      type="button"
                      onClick={() => setLogoDataUrl(undefined)}
                      className="text-xs text-rose-600 hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>
            )}

            {step === 2 && (
              <div className="space-y-4 max-w-md">
                <FormField label="Academic Year" htmlFor="wiz-year" required>
                  <Input
                    id="wiz-year"
                    value={academicYear}
                    onChange={(e) => setAcademicYear(e.target.value)}
                    placeholder="2026–2027"
                  />
                </FormField>
                <div className="flex flex-wrap gap-2">
                  {['2025–2026', '2026–2027', '2027–2028'].map((yr) => (
                    <button
                      key={yr}
                      type="button"
                      onClick={() => setAcademicYear(yr)}
                      className={`h-8 px-3 rounded-lg border text-xs font-medium cursor-pointer ${
                        academicYear === yr
                          ? 'bg-indigo-600 border-indigo-600 text-white'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {yr}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {step === 3 && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-5">
                    <FormField label="Class Name" htmlFor="wiz-cls-name">
                      <Input
                        id="wiz-cls-name"
                        value={clsName}
                        onChange={(e) => setClsName(e.target.value)}
                        placeholder="e.g., Grade 9"
                      />
                    </FormField>
                  </div>
                  <div className="sm:col-span-2">
                    <FormField label="Level" htmlFor="wiz-cls-lvl">
                      <Input
                        id="wiz-cls-lvl"
                        type="number"
                        min={1}
                        max={16}
                        value={clsLevel}
                        onChange={(e) => setClsLevel(Number(e.target.value))}
                      />
                    </FormField>
                  </div>
                  <div className="sm:col-span-3">
                    <FormField label="Sections (comma)" htmlFor="wiz-cls-sec">
                      <Input
                        id="wiz-cls-sec"
                        value={clsSections}
                        onChange={(e) => setClsSections(e.target.value)}
                        placeholder="A, B"
                      />
                    </FormField>
                  </div>
                  <div className="sm:col-span-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full"
                      leftIcon={<Plus className="h-3.5 w-3.5" />}
                      onClick={addDraftClass}
                    >
                      Add
                    </Button>
                  </div>
                </div>
                {draftClasses.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center border border-dashed border-slate-200 rounded-xl">
                    No classes added yet. Skip this step or add your first class above.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {draftClasses.map((c) => (
                      <li
                        key={c.id}
                        className="px-4 py-2.5 flex items-center justify-between text-sm"
                      >
                        <span>
                          <strong>{c.name}</strong>{' '}
                          <span className="text-xs text-slate-500">
                            · Level {c.numericLevel} · Sections: {c.sectionsCsv}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftClasses((prev) => prev.filter((x) => x.id !== c.id))
                          }
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          aria-label="Remove class"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {step === 4 && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-2">
                    <FormField label="Code" htmlFor="wiz-tch-code">
                      <Input
                        id="wiz-tch-code"
                        value={tchCode}
                        onChange={(e) => setTchCode(e.target.value)}
                        placeholder="T-101"
                      />
                    </FormField>
                  </div>
                  <div className="sm:col-span-4">
                    <FormField label="Full Name" htmlFor="wiz-tch-name">
                      <Input
                        id="wiz-tch-name"
                        value={tchName}
                        onChange={(e) => setTchName(e.target.value)}
                        placeholder="Teacher name"
                      />
                    </FormField>
                  </div>
                  <div className="sm:col-span-3">
                    <FormField label="Department" htmlFor="wiz-tch-dept">
                      <Input
                        id="wiz-tch-dept"
                        value={tchDept}
                        onChange={(e) => setTchDept(e.target.value)}
                        placeholder="Mathematics"
                      />
                    </FormField>
                  </div>
                  <div className="sm:col-span-1">
                    <FormField label="Max/wk" htmlFor="wiz-tch-max">
                      <Input
                        id="wiz-tch-max"
                        type="number"
                        min={1}
                        max={48}
                        value={tchMax}
                        onChange={(e) => setTchMax(Number(e.target.value))}
                      />
                    </FormField>
                  </div>
                  <div className="sm:col-span-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full"
                      leftIcon={<Plus className="h-3.5 w-3.5" />}
                      onClick={addDraftTeacher}
                    >
                      Add
                    </Button>
                  </div>
                </div>
                {draftTeachers.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center border border-dashed border-slate-200 rounded-xl">
                    No teachers added yet. Skip or add teachers now — full qualifications and availability can be edited in Teacher Management.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {draftTeachers.map((t) => (
                      <li
                        key={t.id}
                        className="px-4 py-2.5 flex items-center justify-between text-sm"
                      >
                        <span>
                          <strong>{t.name}</strong>{' '}
                          <span className="text-xs text-slate-500">
                            · {t.teacherCode} · {t.department} · Max {t.maxWeeklyPeriods}/wk
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftTeachers((prev) => prev.filter((x) => x.id !== t.id))
                          }
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          aria-label="Remove teacher"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {step === 5 && (
              <div className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-2">
                    <FormField label="Code" htmlFor="wiz-sub-code">
                      <Input
                        id="wiz-sub-code"
                        value={subCode}
                        onChange={(e) => setSubCode(e.target.value)}
                        placeholder="MATH"
                      />
                    </FormField>
                  </div>
                  <div className="sm:col-span-4">
                    <FormField label="Subject Name" htmlFor="wiz-sub-name">
                      <Input
                        id="wiz-sub-name"
                        value={subName}
                        onChange={(e) => setSubName(e.target.value)}
                        placeholder="e.g., Mathematics"
                      />
                    </FormField>
                  </div>
                  <div className="sm:col-span-3">
                    <FormField label="Category" htmlFor="wiz-sub-dept">
                      <Select
                        id="wiz-sub-dept"
                        value={subDept}
                        onChange={(e) =>
                          setSubDept(e.target.value as SubjectDepartment)
                        }
                      >
                        {SUBJECT_DEPARTMENTS.map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </Select>
                    </FormField>
                  </div>
                  <div className="sm:col-span-1">
                    <FormField label="Per/wk" htmlFor="wiz-sub-p">
                      <Input
                        id="wiz-sub-p"
                        type="number"
                        min={1}
                        max={15}
                        value={subPeriods}
                        onChange={(e) => setSubPeriods(Number(e.target.value))}
                      />
                    </FormField>
                  </div>
                  <div className="sm:col-span-2">
                    <Button
                      type="button"
                      variant="outline"
                      className="w-full"
                      leftIcon={<Plus className="h-3.5 w-3.5" />}
                      onClick={addDraftSubject}
                    >
                      Add
                    </Button>
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={subLab}
                    onChange={(e) => setSubLab(e.target.checked)}
                    className="accent-indigo-600"
                  />
                  Requires practical lab
                </label>

                {draftSubjects.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center border border-dashed border-slate-200 rounded-xl">
                    No subjects added yet. Skip or add subjects above.
                  </p>
                ) : (
                  <ul className="divide-y divide-slate-100 border border-slate-200 rounded-xl overflow-hidden">
                    {draftSubjects.map((s) => (
                      <li
                        key={s.id}
                        className="px-4 py-2.5 flex items-center justify-between text-sm"
                      >
                        <span>
                          <strong>{s.name}</strong>{' '}
                          <span className="text-xs text-slate-500">
                            · {s.code} · {s.department} · {s.defaultWeeklyPeriods}p/wk
                            {s.requiresLab ? ' · Lab' : ''}
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftSubjects((prev) => prev.filter((x) => x.id !== s.id))
                          }
                          className="text-slate-400 hover:text-rose-600 cursor-pointer"
                          aria-label="Remove subject"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}

            {step === 6 && (
              <div className="space-y-5">
                <FormField label="Working Days" required hint={`${workingDays.length} selected`}>
                  <div className="flex flex-wrap gap-2">
                    {ALL_DAYS.map((day) => {
                      const active = workingDays.includes(day);
                      return (
                        <button
                          key={day}
                          type="button"
                          onClick={() => toggleDay(day)}
                          className={`h-9 px-3.5 rounded-lg border text-sm font-medium cursor-pointer ${
                            active
                              ? 'bg-indigo-600 border-indigo-600 text-white'
                              : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                          }`}
                        >
                          {day}
                        </button>
                      );
                    })}
                  </div>
                </FormField>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <FormField label="Periods per Day" htmlFor="wiz-ppd" required>
                    <Input
                      id="wiz-ppd"
                      type="number"
                      min={4}
                      max={12}
                      value={periodsPerDay}
                      onChange={(e) => setPeriodsPerDay(Number(e.target.value))}
                    />
                  </FormField>
                  <FormField label="Period Duration (min)" htmlFor="wiz-dur" required>
                    <Input
                      id="wiz-dur"
                      type="number"
                      min={25}
                      max={90}
                      value={periodDurationMinutes}
                      onChange={(e) => setPeriodDurationMinutes(Number(e.target.value))}
                    />
                  </FormField>
                  <FormField label="School Start Time" htmlFor="wiz-start" required>
                    <Input
                      id="wiz-start"
                      type="time"
                      value={schoolStartTime}
                      onChange={(e) => setSchoolStartTime(e.target.value)}
                    />
                  </FormField>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <FormField label="Lunch After Period" htmlFor="wiz-lunch-after" required>
                    <Input
                      id="wiz-lunch-after"
                      type="number"
                      min={1}
                      max={Math.max(1, periodsPerDay - 1)}
                      value={lunchBreakAfterPeriod}
                      onChange={(e) => setLunchBreakAfterPeriod(Number(e.target.value))}
                    />
                  </FormField>
                  <FormField label="Lunch Duration (min)" htmlFor="wiz-lunch-min" required>
                    <Input
                      id="wiz-lunch-min"
                      type="number"
                      min={15}
                      max={90}
                      value={lunchDurationMinutes}
                      onChange={(e) => setLunchDurationMinutes(Number(e.target.value))}
                    />
                  </FormField>
                  <FormField label="Max Consecutive / Teacher" htmlFor="wiz-consec" required>
                    <Input
                      id="wiz-consec"
                      type="number"
                      min={1}
                      max={6}
                      value={maxConsecutive}
                      onChange={(e) => setMaxConsecutive(Number(e.target.value))}
                    />
                  </FormField>
                </div>
              </div>
            )}
          </div>

          {/* Footer Navigation */}
          <div className="px-6 py-4 bg-slate-50/80 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
            <Button
              variant="outline"
              leftIcon={<ArrowLeft className="h-4 w-4" />}
              disabled={step === 1 || saving}
              onClick={() => setStep((s) => Math.max(1, s - 1))}
            >
              Back
            </Button>
            <div className="flex items-center gap-2.5">
              {currentStepMeta.optional && (
                <Button
                  variant="ghost"
                  disabled={saving}
                  onClick={() => setStep((s) => s + 1)}
                >
                  Skip Step
                </Button>
              )}
              <Button
                variant="gradient"
                disabled={saving}
                onClick={handleNext}
                rightIcon={
                  saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : step === 6 ? (
                    <CheckCircle2 className="h-4 w-4" />
                  ) : (
                    <ArrowRight className="h-4 w-4" />
                  )
                }
              >
                {saving
                  ? 'Saving Workspace…'
                  : step === 6
                    ? 'Complete Setup'
                    : 'Continue'}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
