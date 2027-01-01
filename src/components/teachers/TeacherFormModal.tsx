import React, { useEffect, useState } from 'react';
import { Plus, X } from 'lucide-react';
import {
  DayOfWeek,
  EntityStatus,
  FieldErrors,
  SchoolClass,
  SchoolSettings,
  Subject,
  Teacher,
  TeacherAvailabilitySlot,
} from '@/src/types';
import { validateTeacher } from '@/src/services/validationService';
import { Modal } from '@/src/components/ui/Modal';
import { Button } from '@/src/components/ui/Button';
import { FormField, Input, Select } from '@/src/components/ui/FormControls';

const DEPARTMENTS = [
  'Mathematics',
  'Sciences',
  'Languages',
  'Social Studies',
  'Computer Science',
  'Commerce',
  'Arts & Humanities',
  'Physical Education',
];

interface TeacherFormModalProps {
  open: boolean;
  onClose: () => void;
  teacher: Teacher | null;
  existingTeachers: Teacher[];
  subjects: Subject[];
  classes: SchoolClass[];
  settings: SchoolSettings;
  onSave: (payload: Omit<Teacher, 'id' | 'createdAt' | 'updatedAt'>, editingId?: string) => void;
}

export function TeacherFormModal({
  open,
  onClose,
  teacher,
  existingTeachers,
  subjects,
  classes,
  settings,
  onSave,
}: TeacherFormModalProps) {
  const [teacherCode, setTeacherCode] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [department, setDepartment] = useState('Mathematics');
  const [qualifications, setQualifications] = useState<string[]>([]);
  const [qualificationInput, setQualificationInput] = useState('');
  const [specializations, setSpecializations] = useState<string[]>([]);
  const [specializationInput, setSpecializationInput] = useState('');
  const [eligibleSubjectIds, setEligibleSubjectIds] = useState<string[]>([]);
  const [eligibleClassIds, setEligibleClassIds] = useState<string[]>([]);
  const [maxWeeklyPeriods, setMaxWeeklyPeriods] = useState(24);
  const [unavailableDays, setUnavailableDays] = useState<DayOfWeek[]>([]);
  const [availabilityOverrides, setAvailabilityOverrides] = useState<
    TeacherAvailabilitySlot[]
  >([]);
  const [status, setStatus] = useState<EntityStatus>('active');
  const [errors, setErrors] = useState<FieldErrors>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    setQualificationInput('');
    setSpecializationInput('');

    if (teacher) {
      setTeacherCode(teacher.teacherCode);
      setName(teacher.name);
      setEmail(teacher.email ?? '');
      setPhone(teacher.phone ?? '');
      setDepartment(teacher.department);
      setQualifications(teacher.qualifications);
      setSpecializations(teacher.specializations);
      setEligibleSubjectIds(teacher.eligibleSubjectIds);
      setEligibleClassIds(teacher.eligibleClassIds);
      setMaxWeeklyPeriods(teacher.maxWeeklyPeriods);
      setUnavailableDays(teacher.unavailableDays);
      setAvailabilityOverrides(teacher.availabilityOverrides);
      setStatus(teacher.status);
    } else {
      const nextNum = 1001 + existingTeachers.length;
      setTeacherCode(`FAC-${nextNum}`);
      setName('');
      setEmail('');
      setPhone('');
      setDepartment('Mathematics');
      setQualifications([]);
      setSpecializations([]);
      setEligibleSubjectIds([]);
      setEligibleClassIds(classes.map((c) => c.id));
      setMaxWeeklyPeriods(24);
      setUnavailableDays([]);
      setAvailabilityOverrides([]);
      setStatus('active');
    }
  }, [open, teacher, existingTeachers.length, classes]);

  const addQualification = () => {
    const val = qualificationInput.trim();
    if (!val || qualifications.includes(val)) return;
    setQualifications((prev) => [...prev, val]);
    setQualificationInput('');
    setErrors((prev) => ({ ...prev, qualifications: '' }));
  };

  const addSpecialization = () => {
    const val = specializationInput.trim();
    if (!val || specializations.includes(val)) return;
    setSpecializations((prev) => [...prev, val]);
    setSpecializationInput('');
  };

  const toggleSubject = (subjectId: string) => {
    setEligibleSubjectIds((prev) =>
      prev.includes(subjectId) ? prev.filter((id) => id !== subjectId) : [...prev, subjectId]
    );
    setErrors((prev) => ({ ...prev, eligibleSubjectIds: '' }));
  };

  const toggleClass = (classId: string) => {
    setEligibleClassIds((prev) =>
      prev.includes(classId) ? prev.filter((id) => id !== classId) : [...prev, classId]
    );
    setErrors((prev) => ({ ...prev, eligibleClassIds: '' }));
  };

  const toggleDayAvailability = (day: DayOfWeek) => {
    setUnavailableDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const isSlotUnavailable = (day: DayOfWeek, period: number) => {
    if (unavailableDays.includes(day)) return true;
    return availabilityOverrides.some(
      (s) => s.day === day && s.period === period && s.status === 'unavailable'
    );
  };

  const toggleSlot = (day: DayOfWeek, period: number) => {
    if (unavailableDays.includes(day)) return;
    setAvailabilityOverrides((prev) => {
      const exists = prev.some((s) => s.day === day && s.period === period);
      if (exists) {
        return prev.filter((s) => !(s.day === day && s.period === period));
      }
      return [...prev, { day, period, status: 'unavailable' }];
    });
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const pendingQuals = qualificationInput.trim()
      ? Array.from(new Set([...qualifications, qualificationInput.trim()]))
      : qualifications;
    const pendingSpecs = specializationInput.trim()
      ? Array.from(new Set([...specializations, specializationInput.trim()]))
      : specializations;

    const validationErrors = validateTeacher(
      {
        teacherCode,
        name,
        email,
        phone,
        department,
        qualifications: pendingQuals,
        specializations: pendingSpecs,
        eligibleSubjectIds,
        eligibleClassIds,
        maxWeeklyPeriods,
      },
      existingTeachers,
      teacher?.id
    );

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    onSave(
      {
        teacherCode: teacherCode.trim().toUpperCase(),
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim() || undefined,
        department,
        qualifications: pendingQuals,
        specializations: pendingSpecs,
        eligibleSubjectIds,
        eligibleClassIds,
        maxWeeklyPeriods,
        unavailableDays,
        availabilityOverrides,
        status,
      },
      teacher?.id
    );
    onClose();
  };

  const periods = Array.from({ length: settings.periodsPerDay }, (_, i) => i + 1);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={teacher ? 'Edit Teacher Profile' : 'Add New Teacher'}
      description="Configure credentials, subject and class eligibility, weekly period capacity, and availability constraints."
      maxWidth="3xl"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="teacher-form">
            {teacher ? 'Save Changes' : 'Add Teacher'}
          </Button>
        </>
      }
    >
      <form id="teacher-form" onSubmit={handleSubmit} className="space-y-6" noValidate>
        {/* Identity & Contact */}
        <section className="space-y-4">
          <h3 className="text-sm font-semibold text-slate-900">Profile Details</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField label="Teacher ID" htmlFor="tch-code" required error={errors.teacherCode}>
              <Input
                id="tch-code"
                value={teacherCode}
                onChange={(e) => {
                  setTeacherCode(e.target.value);
                  setErrors((prev) => ({ ...prev, teacherCode: '' }));
                }}
                placeholder="FAC-1009"
                className="font-mono"
                hasError={Boolean(errors.teacherCode)}
              />
            </FormField>

            <FormField label="Full Name" htmlFor="tch-name" required error={errors.name}>
              <Input
                id="tch-name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setErrors((prev) => ({ ...prev, name: '' }));
                }}
                placeholder="Enter full name"
                hasError={Boolean(errors.name)}
              />
            </FormField>

            <FormField label="Email Address" htmlFor="tch-email" hint="Optional" error={errors.email}>
              <Input
                id="tch-email"
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setErrors((prev) => ({ ...prev, email: '' }));
                }}
                placeholder="name@school.edu"
                hasError={Boolean(errors.email)}
              />
            </FormField>

            <FormField label="Phone Number" htmlFor="tch-phone" hint="Optional">
              <Input
                id="tch-phone"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+1 (555) 000-0000"
              />
            </FormField>

            <FormField label="Primary Department" htmlFor="tch-dept" required error={errors.department}>
              <Select
                id="tch-dept"
                value={department}
                onChange={(e) => setDepartment(e.target.value)}
              >
                {DEPARTMENTS.map((dept) => (
                  <option key={dept} value={dept}>
                    {dept}
                  </option>
                ))}
              </Select>
            </FormField>

            <div className="grid grid-cols-2 gap-3">
              <FormField
                label="Max Weekly Periods"
                htmlFor="tch-max"
                required
                error={errors.maxWeeklyPeriods}
              >
                <Input
                  id="tch-max"
                  type="number"
                  min={1}
                  max={48}
                  value={maxWeeklyPeriods}
                  onChange={(e) => {
                    setMaxWeeklyPeriods(Number(e.target.value));
                    setErrors((prev) => ({ ...prev, maxWeeklyPeriods: '' }));
                  }}
                  className="tabular-nums"
                  hasError={Boolean(errors.maxWeeklyPeriods)}
                />
              </FormField>

              <FormField label="Status" htmlFor="tch-status">
                <Select
                  id="tch-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as EntityStatus)}
                >
                  <option value="active">Active</option>
                  <option value="inactive">Inactive</option>
                </Select>
              </FormField>
            </div>
          </div>
        </section>

        {/* Qualifications & Specializations */}
        <section className="space-y-4 pt-5 border-t border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">
            Qualifications & Specializations
          </h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <FormField
              label="Qualifications"
              htmlFor="tch-qual-input"
              required
              hint="Press Enter to add"
              error={errors.qualifications}
            >
              <div className="flex gap-2">
                <Input
                  id="tch-qual-input"
                  value={qualificationInput}
                  onChange={(e) => setQualificationInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addQualification();
                    }
                  }}
                  placeholder="e.g., M.Sc. Physics, B.Ed."
                  hasError={Boolean(errors.qualifications)}
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={addQualification}
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                >
                  Add
                </Button>
              </div>
              {qualifications.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1.5 text-xs text-slate-700">
                  {qualifications.map((item) => (
                    <span key={item} className="inline-flex items-center gap-1 font-medium">
                      {item}
                      <button
                        type="button"
                        onClick={() =>
                          setQualifications((prev) => prev.filter((q) => q !== item))
                        }
                        aria-label={`Remove ${item}`}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </FormField>

            <FormField
              label="Specializations"
              htmlFor="tch-spec-input"
              hint="Optional · Press Enter"
            >
              <div className="flex gap-2">
                <Input
                  id="tch-spec-input"
                  value={specializationInput}
                  onChange={(e) => setSpecializationInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addSpecialization();
                    }
                  }}
                  placeholder="e.g., Optics, Lab Prep"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={addSpecialization}
                  leftIcon={<Plus className="h-3.5 w-3.5" />}
                >
                  Add
                </Button>
              </div>
              {specializations.length > 0 && (
                <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1.5 text-xs text-slate-700">
                  {specializations.map((item) => (
                    <span key={item} className="inline-flex items-center gap-1 font-medium">
                      {item}
                      <button
                        type="button"
                        onClick={() =>
                          setSpecializations((prev) => prev.filter((s) => s !== item))
                        }
                        aria-label={`Remove ${item}`}
                        className="text-slate-400 hover:text-red-600 cursor-pointer"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </FormField>
          </div>
        </section>

        {/* Eligibility */}
        <section className="space-y-4 pt-5 border-t border-slate-200">
          <h3 className="text-sm font-semibold text-slate-900">Teaching Eligibility</h3>

          <FormField
            label="Eligible Subjects"
            required
            hint={`${eligibleSubjectIds.length} selected`}
            error={errors.eligibleSubjectIds}
          >
            {subjects.length === 0 ? (
              <p className="text-xs text-slate-500">
                No subjects created yet. Add subjects in Subject Management first.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {subjects.map((sub) => {
                  const selected = eligibleSubjectIds.includes(sub.id);
                  return (
                    <label
                      key={sub.id}
                      className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-sm cursor-pointer transition-colors ${
                        selected
                          ? 'border-blue-600 bg-blue-50 text-blue-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleSubject(sub.id)}
                        className="rounded border-slate-300 text-blue-700 accent-blue-700"
                      />
                      <span className="truncate font-medium">{sub.name}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </FormField>

          <FormField
            label="Eligible Classes"
            required
            hint={`${eligibleClassIds.length} selected`}
            error={errors.eligibleClassIds}
          >
            {classes.length === 0 ? (
              <p className="text-xs text-slate-500">
                No classes created yet. Add classes in Class & Section Management first.
              </p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {classes.map((cls) => {
                  const selected = eligibleClassIds.includes(cls.id);
                  return (
                    <label
                      key={cls.id}
                      className={`inline-flex items-center gap-2 px-3 py-2 rounded-lg border text-sm cursor-pointer transition-colors ${
                        selected
                          ? 'border-blue-600 bg-blue-50 text-blue-900'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={selected}
                        onChange={() => toggleClass(cls.id)}
                        className="rounded border-slate-300 accent-blue-700"
                      />
                      <span className="font-medium whitespace-nowrap">{cls.name}</span>
                    </label>
                  );
                })}
              </div>
            )}
          </FormField>
        </section>

        {/* Weekly Availability Matrix */}
        <section className="space-y-3 pt-5 border-t border-slate-200">
          <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">Weekly Availability</h3>
            <p className="text-xs text-slate-500">
              Click a period to mark unavailable, or toggle an entire day off.
            </p>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-lg">
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200">
                  <th className="py-2.5 px-3 text-left font-medium text-slate-600 whitespace-nowrap">
                    Day
                  </th>
                  <th className="py-2.5 px-2 text-center font-medium text-slate-600 whitespace-nowrap">
                    Day Off
                  </th>
                  {periods.map((p) => (
                    <th
                      key={p}
                      className="py-2.5 px-2 text-center font-mono font-medium text-slate-600 tabular-nums"
                    >
                      P{p}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {settings.workingDays.map((day) => {
                  const fullDayOff = unavailableDays.includes(day);
                  return (
                    <tr key={day} className="hover:bg-slate-50/50">
                      <td className="py-2 px-3 font-medium text-slate-800 whitespace-nowrap">
                        {day}
                      </td>
                      <td className="py-2 px-2 text-center">
                        <input
                          type="checkbox"
                          checked={fullDayOff}
                          onChange={() => toggleDayAvailability(day)}
                          aria-label={`Mark ${day} completely unavailable`}
                          className="accent-red-600 cursor-pointer"
                        />
                      </td>
                      {periods.map((p) => {
                        const blocked = isSlotUnavailable(day, p);
                        return (
                          <td key={p} className="py-1.5 px-1 text-center">
                            <button
                              type="button"
                              disabled={fullDayOff}
                              onClick={() => toggleSlot(day, p)}
                              aria-label={`${day} period ${p}: ${
                                blocked ? 'Unavailable' : 'Available'
                              }`}
                              className={`h-7 w-full min-w-[30px] rounded border text-[11px] font-medium transition-colors cursor-pointer disabled:cursor-not-allowed ${
                                blocked
                                  ? 'bg-red-50 border-red-200 text-red-700'
                                  : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                              }`}
                            >
                              {blocked ? 'Off' : 'OK'}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      </form>
    </Modal>
  );
}
