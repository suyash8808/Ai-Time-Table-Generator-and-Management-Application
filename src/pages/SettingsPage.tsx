import React, { useEffect, useState } from 'react';
import {
  Building2,
  Download,
  LogOut,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { ALL_DAYS, DayOfWeek, FieldErrors } from '@/src/types';
import { useAuth } from '@/src/contexts/AuthContext';
import { AcademicStore } from '@/src/hooks/useAcademicStore';
import { validateSettings } from '@/src/services/validationService';
import { getFirebaseProjectInfo } from '@/src/services/database/firebase';
import { firestoreAdapterStatus } from '@/src/services/database/firestoreContract';
import { PageHeader } from '@/src/components/ui/PageHeader';
import { Button } from '@/src/components/ui/Button';
import { ConfirmDialog } from '@/src/components/ui/ConfirmDialog';
import { FormField, Input } from '@/src/components/ui/FormControls';

interface SettingsPageProps {
  store: AcademicStore;
}

export function SettingsPage({ store }: SettingsPageProps) {
  const { userProfile, workspace, signOutUser, reopenSetupWizard } = useAuth();
  const { state, adapterInfo, actions, notify } = store;
  const firebaseInfo = getFirebaseProjectInfo();

  const [schoolName, setSchoolName] = useState(state.settings.schoolName);
  const [academicYear, setAcademicYear] = useState(state.settings.academicYear);
  const [schoolAddress, setSchoolAddress] = useState(state.settings.schoolAddress ?? '');
  const [schoolPhone, setSchoolPhone] = useState(state.settings.schoolPhone ?? '');
  const [principalName, setPrincipalName] = useState(state.settings.principalName ?? '');
  const [logoDataUrl, setLogoDataUrl] = useState<string | undefined>(
    state.settings.logoDataUrl
  );
  const [workingDays, setWorkingDays] = useState<DayOfWeek[]>(state.settings.workingDays);
  const [periodsPerDay, setPeriodsPerDay] = useState(state.settings.periodsPerDay);
  const [periodDurationMinutes, setPeriodDurationMinutes] = useState(
    state.settings.periodDurationMinutes
  );
  const [schoolStartTime, setSchoolStartTime] = useState(state.settings.schoolStartTime);
  const [lunchBreakAfterPeriod, setLunchBreakAfterPeriod] = useState(
    state.settings.lunchBreakAfterPeriod
  );
  const [lunchDurationMinutes, setLunchDurationMinutes] = useState(
    state.settings.lunchDurationMinutes
  );
  const [shortBreakAfterPeriod, setShortBreakAfterPeriod] = useState(
    state.settings.shortBreakAfterPeriod ?? 2
  );
  const [shortBreakDurationMinutes, setShortBreakDurationMinutes] = useState(
    state.settings.shortBreakDurationMinutes ?? 15
  );
  const [maxConsecutivePeriodsPerTeacher, setMaxConsecutivePeriodsPerTeacher] = useState(
    state.settings.maxConsecutivePeriodsPerTeacher
  );
  const [errors, setErrors] = useState<FieldErrors>({});

  const [clearDialogOpen, setClearDialogOpen] = useState(false);

  useEffect(() => {
    setSchoolName(state.settings.schoolName);
    setAcademicYear(state.settings.academicYear);
    setSchoolAddress(state.settings.schoolAddress ?? '');
    setSchoolPhone(state.settings.schoolPhone ?? '');
    setPrincipalName(state.settings.principalName ?? '');
    setLogoDataUrl(state.settings.logoDataUrl);
    setWorkingDays(state.settings.workingDays);
    setPeriodsPerDay(state.settings.periodsPerDay);
    setPeriodDurationMinutes(state.settings.periodDurationMinutes);
    setSchoolStartTime(state.settings.schoolStartTime);
    setLunchBreakAfterPeriod(state.settings.lunchBreakAfterPeriod);
    setLunchDurationMinutes(state.settings.lunchDurationMinutes);
    setShortBreakAfterPeriod(state.settings.shortBreakAfterPeriod ?? 2);
    setShortBreakDurationMinutes(state.settings.shortBreakDurationMinutes ?? 15);
    setMaxConsecutivePeriodsPerTeacher(state.settings.maxConsecutivePeriodsPerTeacher);
  }, [state.settings]);

  const toggleDay = (day: DayOfWeek) => {
    setWorkingDays((prev) => {
      const exists = prev.includes(day);
      const next = exists ? prev.filter((d) => d !== day) : [...prev, day];
      return ALL_DAYS.filter((d) => next.includes(d));
    });
    setErrors((prev) => ({ ...prev, workingDays: '' }));
  };

  const handleLogoUpload = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      notify('error', 'Invalid file', 'Choose a PNG, JPG, or WebP logo image.');
      return;
    }
    if (file.size > 100 * 1024) {
      notify('error', 'Logo too large', 'Please keep your logo under 100 KB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.length <= 150000) {
        setLogoDataUrl(reader.result);
      } else {
        notify('error', 'Logo too large', 'Please choose a smaller image file.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSave = (event: React.FormEvent) => {
    event.preventDefault();
    const candidate = {
      schoolName,
      academicYear,
      schoolAddress: schoolAddress.trim() || undefined,
      schoolPhone: schoolPhone.trim() || undefined,
      principalName: principalName.trim() || undefined,
      logoDataUrl,
      workingDays,
      periodsPerDay,
      periodDurationMinutes,
      schoolStartTime,
      shortBreakAfterPeriod: shortBreakAfterPeriod || undefined,
      shortBreakDurationMinutes: shortBreakDurationMinutes || undefined,
      lunchBreakAfterPeriod,
      lunchDurationMinutes,
      maxConsecutivePeriodsPerTeacher,
      updatedAt: state.settings.updatedAt,
    };

    const validationErrors = validateSettings(candidate);
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    actions.updateSettings({
      schoolName,
      academicYear,
      schoolAddress: schoolAddress.trim() || undefined,
      schoolPhone: schoolPhone.trim() || undefined,
      principalName: principalName.trim() || undefined,
      logoDataUrl,
      workingDays,
      periodsPerDay,
      periodDurationMinutes,
      schoolStartTime,
      shortBreakAfterPeriod: shortBreakAfterPeriod || undefined,
      shortBreakDurationMinutes: shortBreakDurationMinutes || undefined,
      lunchBreakAfterPeriod,
      lunchDurationMinutes,
      maxConsecutivePeriodsPerTeacher,
    });
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title="Settings"
        description="Configure your institution profile, school logo for PDF exports, weekly bell schedule, and isolated Cloud Firestore workspace controls."
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 items-start">
        <form
          onSubmit={handleSave}
          className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden"
          noValidate
        >
          <div className="px-5 sm:px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-slate-900">
              Institution & Schedule Policy
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Saved directly to your private Cloud Firestore workspace and applied to PDF exports.
            </p>
          </div>

          <div className="p-5 sm:p-6 space-y-6">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                label="Institution Name"
                htmlFor="set-name"
                required
                error={errors.schoolName}
              >
                <Input
                  id="set-name"
                  value={schoolName}
                  onChange={(e) => {
                    setSchoolName(e.target.value);
                    setErrors((prev) => ({ ...prev, schoolName: '' }));
                  }}
                  placeholder="Enter your school name"
                  hasError={Boolean(errors.schoolName)}
                />
              </FormField>

              <FormField
                label="Academic Year"
                htmlFor="set-year"
                required
                error={errors.academicYear}
              >
                <Input
                  id="set-year"
                  value={academicYear}
                  onChange={(e) => {
                    setAcademicYear(e.target.value);
                    setErrors((prev) => ({ ...prev, academicYear: '' }));
                  }}
                  placeholder="2026–2027"
                  hasError={Boolean(errors.academicYear)}
                />
              </FormField>

              <FormField label="Principal / Head" htmlFor="set-principal" hint="Optional">
                <Input
                  id="set-principal"
                  value={principalName}
                  onChange={(e) => setPrincipalName(e.target.value)}
                  placeholder="Full name"
                />
              </FormField>

              <FormField label="Phone Number" htmlFor="set-phone" hint="Optional">
                <Input
                  id="set-phone"
                  value={schoolPhone}
                  onChange={(e) => setSchoolPhone(e.target.value)}
                  placeholder="School contact number"
                />
              </FormField>
            </div>

            <FormField label="School Address" htmlFor="set-address" hint="Optional">
              <Input
                id="set-address"
                value={schoolAddress}
                onChange={(e) => setSchoolAddress(e.target.value)}
                placeholder="Street, city, postal code"
              />
            </FormField>

            <div className="flex flex-wrap items-center gap-4">
              {logoDataUrl ? (
                <img
                  src={logoDataUrl}
                  alt="School logo"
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
                  <span>{logoDataUrl ? 'Replace School Logo' : 'Upload School Logo'}</span>
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    onChange={handleLogoUpload}
                    className="hidden"
                  />
                </label>
                <p className="text-[11px] text-slate-400">
                  PNG/JPG/WebP under 100 KB. Printed in exported PDF headers.
                </p>
              </div>
              {logoDataUrl && (
                <button
                  type="button"
                  onClick={() => setLogoDataUrl(undefined)}
                  className="text-xs font-medium text-rose-600 hover:underline cursor-pointer"
                >
                  Remove Logo
                </button>
              )}
            </div>

            <FormField
              label="Working Days"
              required
              hint={`${workingDays.length} selected`}
              error={errors.workingDays}
            >
              <div className="flex flex-wrap gap-2">
                {ALL_DAYS.map((day) => {
                  const selected = workingDays.includes(day);
                  return (
                    <button
                      key={day}
                      type="button"
                      onClick={() => toggleDay(day)}
                      className={`h-9 px-3.5 rounded-lg border text-sm font-medium transition-colors cursor-pointer ${
                        selected
                          ? 'bg-blue-700 border-blue-700 text-white'
                          : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      {day}
                    </button>
                  );
                })}
              </div>
            </FormField>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
              <FormField
                label="Periods per Day"
                htmlFor="set-periods"
                required
                error={errors.periodsPerDay}
              >
                <Input
                  id="set-periods"
                  type="number"
                  min={4}
                  max={12}
                  value={periodsPerDay}
                  onChange={(e) => {
                    setPeriodsPerDay(Number(e.target.value));
                    setErrors((prev) => ({ ...prev, periodsPerDay: '' }));
                  }}
                  className="tabular-nums"
                  hasError={Boolean(errors.periodsPerDay)}
                />
              </FormField>

              <FormField
                label="Period Length (min)"
                htmlFor="set-duration"
                required
                error={errors.periodDurationMinutes}
              >
                <Input
                  id="set-duration"
                  type="number"
                  min={25}
                  max={90}
                  value={periodDurationMinutes}
                  onChange={(e) => {
                    setPeriodDurationMinutes(Number(e.target.value));
                    setErrors((prev) => ({ ...prev, periodDurationMinutes: '' }));
                  }}
                  className="tabular-nums"
                  hasError={Boolean(errors.periodDurationMinutes)}
                />
              </FormField>

              <FormField label="School Start Time" htmlFor="set-start" required>
                <Input
                  id="set-start"
                  type="time"
                  value={schoolStartTime}
                  onChange={(e) => setSchoolStartTime(e.target.value)}
                  className="font-mono tabular-nums"
                />
              </FormField>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <FormField
                label="Lunch After Period"
                htmlFor="set-lunch-after"
                required
                error={errors.lunchBreakAfterPeriod}
              >
                <Input
                  id="set-lunch-after"
                  type="number"
                  min={1}
                  max={Math.max(1, periodsPerDay - 1)}
                  value={lunchBreakAfterPeriod}
                  onChange={(e) => {
                    setLunchBreakAfterPeriod(Number(e.target.value));
                    setErrors((prev) => ({ ...prev, lunchBreakAfterPeriod: '' }));
                  }}
                  className="tabular-nums"
                  hasError={Boolean(errors.lunchBreakAfterPeriod)}
                />
              </FormField>

              <FormField label="Lunch Duration (min)" htmlFor="set-lunch-min" required>
                <Input
                  id="set-lunch-min"
                  type="number"
                  min={15}
                  max={90}
                  value={lunchDurationMinutes}
                  onChange={(e) => setLunchDurationMinutes(Number(e.target.value))}
                  className="tabular-nums"
                />
              </FormField>

              <FormField
                label="Max Consecutive / Teacher"
                htmlFor="set-max-consec"
                required
                error={errors.maxConsecutivePeriodsPerTeacher}
              >
                <Input
                  id="set-max-consec"
                  type="number"
                  min={1}
                  max={6}
                  value={maxConsecutivePeriodsPerTeacher}
                  onChange={(e) => {
                    setMaxConsecutivePeriodsPerTeacher(Number(e.target.value));
                    setErrors((prev) => ({
                      ...prev,
                      maxConsecutivePeriodsPerTeacher: '',
                    }));
                  }}
                  className="tabular-nums"
                  hasError={Boolean(errors.maxConsecutivePeriodsPerTeacher)}
                />
              </FormField>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <FormField
                label="Short Break After Period"
                htmlFor="set-short-after"
                hint="Optional (0 for none)"
                error={errors.shortBreakAfterPeriod}
              >
                <Input
                  id="set-short-after"
                  type="number"
                  min={0}
                  max={Math.max(1, periodsPerDay - 1)}
                  value={shortBreakAfterPeriod}
                  onChange={(e) => {
                    setShortBreakAfterPeriod(Number(e.target.value));
                    setErrors((prev) => ({ ...prev, shortBreakAfterPeriod: '' }));
                  }}
                  className="tabular-nums"
                  hasError={Boolean(errors.shortBreakAfterPeriod)}
                />
              </FormField>

              <FormField
                label="Short Break Duration (min)"
                htmlFor="set-short-min"
                hint="Optional"
              >
                <Input
                  id="set-short-min"
                  type="number"
                  min={5}
                  max={45}
                  value={shortBreakDurationMinutes}
                  onChange={(e) => setShortBreakDurationMinutes(Number(e.target.value))}
                  className="tabular-nums"
                />
              </FormField>
            </div>
          </div>

          <div className="px-5 sm:px-6 py-4 border-t border-slate-200 bg-slate-50/70 flex items-center justify-end">
            <Button variant="gradient" type="submit">
              Save Schedule Settings
            </Button>
          </div>
        </form>

        {/* Right Column */}
        <div className="space-y-6">
          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">
                Account & Cloud Workspace
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Isolated per-administrator Firebase storage
              </p>
            </div>
            <dl className="divide-y divide-slate-100 text-sm">
              <div className="px-5 py-3.5 flex items-baseline justify-between gap-3">
                <dt className="text-slate-600">Administrator</dt>
                <dd className="text-xs font-medium text-slate-900 text-right truncate max-w-[180px]">
                  {userProfile?.email ?? '—'}
                </dd>
              </div>
              <div className="px-5 py-3.5 flex items-baseline justify-between gap-3">
                <dt className="text-slate-600">Workspace ID</dt>
                <dd className="text-[11px] font-mono text-slate-700 text-right truncate max-w-[160px]">
                  {workspace?.workspaceId ?? '—'}
                </dd>
              </div>
              <div className="px-5 py-3.5 flex items-baseline justify-between gap-3">
                <dt className="text-slate-600">Active Storage</dt>
                <dd className="text-xs font-semibold text-teal-700 text-right">
                  {adapterInfo.adapterName}
                </dd>
              </div>
              <div className="px-5 py-3.5 flex items-baseline justify-between gap-3">
                <dt className="text-slate-600">Database Status</dt>
                <dd className="text-xs font-medium text-slate-800 text-right">
                  {firestoreAdapterStatus.provider}
                </dd>
              </div>
              <div className="px-5 py-3.5 flex items-baseline justify-between gap-3">
                <dt className="text-slate-600">Firebase Project</dt>
                <dd className="text-[11px] font-mono text-slate-700 text-right">
                  {firebaseInfo.projectId}
                </dd>
              </div>
            </dl>
          </section>

          <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200">
              <h2 className="text-base font-semibold text-slate-900">
                Workspace Controls
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Backup, setup wizard, and account actions
              </p>
            </div>
            <div className="p-5 space-y-2.5">
              <Button
                variant="outline"
                className="w-full justify-start"
                leftIcon={<Download className="h-4 w-4" />}
                onClick={actions.exportSnapshot}
              >
                Export JSON Snapshot
              </Button>
              <Button
                variant="outline"
                className="w-full justify-start"
                leftIcon={<RotateCcw className="h-4 w-4" />}
                onClick={() => void reopenSetupWizard()}
              >
                Re-open Setup Wizard
              </Button>
              <Button
                variant="outline"
                className="w-full justify-start"
                leftIcon={<LogOut className="h-4 w-4" />}
                onClick={() => void signOutUser()}
              >
                Sign Out of Google Account
              </Button>
              <Button
                variant="outline"
                className="w-full justify-start text-red-700 hover:bg-red-50 hover:text-red-800 border-red-200"
                leftIcon={<Trash2 className="h-4 w-4" />}
                onClick={() => setClearDialogOpen(true)}
              >
                Clear All Workspace Data
              </Button>
            </div>
          </section>
        </div>
      </div>

      <ConfirmDialog
        open={clearDialogOpen}
        onClose={() => setClearDialogOpen(false)}
        onConfirm={actions.clearAllData}
        title="Clear All Workspace Data"
        description="This will permanently delete all teachers, subjects, classes, sections, teaching assignments, generated timetables, and chat history from your Cloud Firestore workspace."
        impactNote="Your school profile and schedule policy settings will be preserved."
        confirmLabel="Clear Workspace"
      />
    </div>
  );
}
