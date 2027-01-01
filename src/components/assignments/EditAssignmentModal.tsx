import React, { useEffect, useMemo, useState } from 'react';
import { FieldErrors, SchoolClass, Subject, Teacher, TeachingAssignment } from '@/src/types';
import { validateAssignment } from '@/src/services/validationService';
import { Modal } from '@/src/components/ui/Modal';
import { Button } from '@/src/components/ui/Button';
import { FormField, Input, Select, Textarea } from '@/src/components/ui/FormControls';

interface EditAssignmentModalProps {
  open: boolean;
  onClose: () => void;
  assignment: TeachingAssignment | null;
  allAssignments: TeachingAssignment[];
  classes: SchoolClass[];
  subjects: Subject[];
  teachers: Teacher[];
  onSave: (
    assignmentId: string,
    updates: Partial<Omit<TeachingAssignment, 'id' | 'createdAt' | 'updatedAt'>>
  ) => void;
}

export function EditAssignmentModal({
  open,
  onClose,
  assignment,
  allAssignments,
  classes,
  subjects,
  teachers,
  onSave,
}: EditAssignmentModalProps) {
  const [teacherId, setTeacherId] = useState('');
  const [requiredWeeklyPeriods, setRequiredWeeklyPeriods] = useState(4);
  const [notes, setNotes] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});

  useEffect(() => {
    if (!open || !assignment) return;
    setTeacherId(assignment.teacherId);
    setRequiredWeeklyPeriods(assignment.requiredWeeklyPeriods);
    setNotes(assignment.notes ?? '');
    setErrors({});
  }, [open, assignment]);

  const cls = classes.find((c) => c.id === assignment?.classId);
  const sec = cls?.sections.find((s) => s.id === assignment?.sectionId);
  const sub = subjects.find((s) => s.id === assignment?.subjectId);

  const eligibleTeachers = useMemo(() => {
    if (!assignment) return [];
    return teachers.filter(
      (t) =>
        t.status === 'active' &&
        t.eligibleSubjectIds.includes(assignment.subjectId) &&
        t.eligibleClassIds.includes(assignment.classId)
    );
  }, [assignment, teachers]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!assignment) return;

    const validationErrors = validateAssignment(
      {
        classId: assignment.classId,
        sectionId: assignment.sectionId,
        subjectId: assignment.subjectId,
        teacherId,
        requiredWeeklyPeriods,
      },
      allAssignments,
      teachers,
      assignment.id
    );

    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    onSave(assignment.id, {
      teacherId,
      requiredWeeklyPeriods,
      notes,
    });
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Edit Teaching Assignment"
      description={
        assignment
          ? `${cls?.name ?? 'Class'} – Section ${sec?.name ?? '?'} · ${sub?.name ?? 'Subject'}`
          : undefined
      }
      maxWidth="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="edit-assignment-form">
            Save Changes
          </Button>
        </>
      }
    >
      <form id="edit-assignment-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
        <FormField
          label="Eligible Teacher"
          htmlFor="edit-asg-teacher"
          required
          error={errors.teacherId}
        >
          <Select
            id="edit-asg-teacher"
            value={teacherId}
            onChange={(e) => {
              setTeacherId(e.target.value);
              setErrors((prev) => ({ ...prev, teacherId: '' }));
            }}
            hasError={Boolean(errors.teacherId)}
          >
            <option value="">Select teacher</option>
            {eligibleTeachers.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} ({t.teacherCode}) · Max {t.maxWeeklyPeriods} periods/wk
              </option>
            ))}
          </Select>
        </FormField>

        <FormField
          label="Required Weekly Periods"
          htmlFor="edit-asg-periods"
          required
          error={errors.requiredWeeklyPeriods}
        >
          <Input
            id="edit-asg-periods"
            type="number"
            min={1}
            max={15}
            value={requiredWeeklyPeriods}
            onChange={(e) => {
              setRequiredWeeklyPeriods(Number(e.target.value));
              setErrors((prev) => ({ ...prev, requiredWeeklyPeriods: '' }));
            }}
            className="tabular-nums"
            hasError={Boolean(errors.requiredWeeklyPeriods)}
          />
        </FormField>

        <FormField label="Scheduling Notes" htmlFor="edit-asg-notes" hint="Optional">
          <Textarea
            id="edit-asg-notes"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g., Prefer consecutive periods for lab practicals"
          />
        </FormField>
      </form>
    </Modal>
  );
}
