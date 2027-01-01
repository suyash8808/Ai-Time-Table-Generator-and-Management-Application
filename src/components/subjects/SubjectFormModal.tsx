import React, { useEffect, useState } from 'react';
import {
  EntityStatus,
  FieldErrors,
  SchoolClass,
  Subject,
  SubjectDepartment,
} from '@/src/types';
import { validateSubject } from '@/src/services/validationService';
import { Modal } from '@/src/components/ui/Modal';
import { Button } from '@/src/components/ui/Button';
import { FormField, Input, Select, Textarea } from '@/src/components/ui/FormControls';

const SUBJECT_CATEGORIES: SubjectDepartment[] = [
  'Mathematics',
  'Sciences',
  'Languages',
  'Social Studies',
  'Computer Science',
  'Commerce',
  'Arts & Humanities',
  'Physical Education',
];

interface SubjectFormModalProps {
  open: boolean;
  onClose: () => void;
  subject: Subject | null;
  existingSubjects: Subject[];
  classes: SchoolClass[];
  onSave: (payload: Omit<Subject, 'id' | 'createdAt' | 'updatedAt'>, editingId?: string) => void;
}

export function SubjectFormModal({
  open,
  onClose,
  subject,
  existingSubjects,
  classes,
  onSave,
}: SubjectFormModalProps) {
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [department, setDepartment] = useState<SubjectDepartment>('Sciences');
  const [defaultWeeklyPeriods, setDefaultWeeklyPeriods] = useState(4);
  const [applicableClassIds, setApplicableClassIds] = useState<string[]>([]);
  const [requiresLab, setRequiresLab] = useState(false);
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<EntityStatus>('active');
  const [errors, setErrors] = useState<FieldErrors>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (subject) {
      setCode(subject.code);
      setName(subject.name);
      setDepartment(subject.department);
      setDefaultWeeklyPeriods(subject.defaultWeeklyPeriods);
      setApplicableClassIds(
        subject.applicableClassIds && subject.applicableClassIds.length > 0
          ? subject.applicableClassIds
          : classes.map((c) => c.id)
      );
      setRequiresLab(subject.requiresLab);
      setDescription(subject.description ?? '');
      setStatus(subject.status);
    } else {
      setCode('');
      setName('');
      setDepartment('Sciences');
      setDefaultWeeklyPeriods(4);
      setApplicableClassIds(classes.map((c) => c.id));
      setRequiresLab(false);
      setDescription('');
      setStatus('active');
    }
  }, [open, subject, classes]);

  const toggleClass = (classId: string) => {
    setApplicableClassIds((prev) =>
      prev.includes(classId) ? prev.filter((id) => id !== classId) : [...prev, classId]
    );
  };

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const validationErrors = validateSubject(
      { code, name, department, defaultWeeklyPeriods },
      existingSubjects,
      subject?.id
    );
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    onSave(
      {
        code: code.trim().toUpperCase(),
        name: name.trim(),
        department,
        defaultWeeklyPeriods,
        applicableClassIds,
        requiresLab,
        description: description.trim() || undefined,
        status,
      },
      subject?.id
    );
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={subject ? 'Edit Subject' : 'Add Subject'}
      description="Configure subject code, category, applicable classes, required weekly periods, and specialist lab requirements."
      maxWidth="lg"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button variant="gradient" type="submit" form="subject-form">
            {subject ? 'Save Changes' : 'Add Subject'}
          </Button>
        </>
      }
    >
      <form id="subject-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Subject Code" htmlFor="sub-code" required error={errors.code}>
            <Input
              id="sub-code"
              value={code}
              onChange={(e) => {
                setCode(e.target.value);
                setErrors((prev) => ({ ...prev, code: '' }));
              }}
              placeholder="e.g., PHY-201"
              className="font-mono"
              hasError={Boolean(errors.code)}
            />
          </FormField>

          <FormField
            label="Required Weekly Periods"
            htmlFor="sub-periods"
            required
            error={errors.defaultWeeklyPeriods}
          >
            <Input
              id="sub-periods"
              type="number"
              min={1}
              max={15}
              value={defaultWeeklyPeriods}
              onChange={(e) => {
                setDefaultWeeklyPeriods(Number(e.target.value));
                setErrors((prev) => ({ ...prev, defaultWeeklyPeriods: '' }));
              }}
              className="tabular-nums"
              hasError={Boolean(errors.defaultWeeklyPeriods)}
            />
          </FormField>
        </div>

        <FormField label="Subject Name" htmlFor="sub-name" required error={errors.name}>
          <Input
            id="sub-name"
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setErrors((prev) => ({ ...prev, name: '' }));
            }}
            placeholder="e.g., Applied Physics"
            hasError={Boolean(errors.name)}
          />
        </FormField>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Subject Category" htmlFor="sub-dept" required>
            <Select
              id="sub-dept"
              value={department}
              onChange={(e) => setDepartment(e.target.value as SubjectDepartment)}
            >
              {SUBJECT_CATEGORIES.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </Select>
          </FormField>

          <FormField label="Status" htmlFor="sub-status">
            <Select
              id="sub-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as EntityStatus)}
            >
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
          </FormField>
        </div>

        {classes.length > 0 && (
          <FormField
            label="Applicable Classes"
            hint={`${applicableClassIds.length} selected`}
          >
            <div className="flex flex-wrap gap-2">
              {classes.map((cls) => {
                const selected = applicableClassIds.includes(cls.id);
                return (
                  <label
                    key={cls.id}
                    className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border text-xs font-medium cursor-pointer transition-colors ${
                      selected
                        ? 'border-teal-600 bg-teal-50 text-teal-900'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() => toggleClass(cls.id)}
                      className="accent-teal-600"
                    />
                    <span>{cls.name}</span>
                  </label>
                );
              })}
            </div>
          </FormField>
        )}

        <FormField label="Description" htmlFor="sub-desc" hint="Optional">
          <Textarea
            id="sub-desc"
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Brief curriculum scope or laboratory notes..."
          />
        </FormField>

        <label className="flex items-center gap-2.5 px-3.5 py-3 rounded-xl border border-slate-200 bg-slate-50/70 text-sm text-slate-800 cursor-pointer">
          <input
            type="checkbox"
            checked={requiresLab}
            onChange={(e) => setRequiresLab(e.target.checked)}
            className="accent-teal-600"
          />
          <span>Requires laboratory or dedicated specialist room</span>
        </label>
      </form>
    </Modal>
  );
}
