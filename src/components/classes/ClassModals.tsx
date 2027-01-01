import React, { useEffect, useState } from 'react';
import { FieldErrors, SchoolClass, Section, Teacher } from '@/src/types';
import { validateClass, validateSection } from '@/src/services/validationService';
import { Modal } from '@/src/components/ui/Modal';
import { Button } from '@/src/components/ui/Button';
import { FormField, Input, Select } from '@/src/components/ui/FormControls';

interface ClassFormModalProps {
  open: boolean;
  onClose: () => void;
  schoolClass: SchoolClass | null;
  existingClasses: SchoolClass[];
  onSave: (
    payload: {
      name: string;
      numericLevel: number;
      academicTrack?: string;
      initialSections?: string[];
    },
    editingId?: string
  ) => void;
}

export function ClassFormModal({
  open,
  onClose,
  schoolClass,
  existingClasses,
  onSave,
}: ClassFormModalProps) {
  const [name, setName] = useState('');
  const [numericLevel, setNumericLevel] = useState(9);
  const [academicTrack, setAcademicTrack] = useState('');
  const [initialSectionsText, setInitialSectionsText] = useState('A, B');
  const [errors, setErrors] = useState<FieldErrors>({});

  useEffect(() => {
    if (!open) return;
    setErrors({});
    if (schoolClass) {
      setName(schoolClass.name);
      setNumericLevel(schoolClass.numericLevel);
      setAcademicTrack(schoolClass.academicTrack ?? '');
      setInitialSectionsText('');
    } else {
      setName('');
      setNumericLevel(9);
      setAcademicTrack('');
      setInitialSectionsText('A, B');
    }
  }, [open, schoolClass]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const validationErrors = validateClass(
      name,
      numericLevel,
      existingClasses,
      schoolClass?.id
    );
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    const initialSections = schoolClass
      ? undefined
      : Array.from(
          new Set(
            initialSectionsText
              .split(',')
              .map((s) => s.trim().toUpperCase())
              .filter(Boolean)
          )
        );

    onSave(
      {
        name: name.trim(),
        numericLevel,
        academicTrack: academicTrack.trim() || undefined,
        initialSections,
      },
      schoolClass?.id
    );
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={schoolClass ? 'Edit Class' : 'Add New Class'}
      description="Create grade levels such as 9th, 10th, 11th, or 12th and optionally add initial sections."
      maxWidth="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="class-form">
            {schoolClass ? 'Save Changes' : 'Create Class'}
          </Button>
        </>
      }
    >
      <form id="class-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="sm:col-span-2">
            <FormField label="Class Name" htmlFor="cls-name" required error={errors.name}>
              <Input
                id="cls-name"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setErrors((prev) => ({ ...prev, name: '' }));
                }}
                placeholder="e.g., 9th Grade"
                hasError={Boolean(errors.name)}
              />
            </FormField>
          </div>
          <FormField
            label="Grade Level"
            htmlFor="cls-level"
            required
            error={errors.numericLevel}
          >
            <Input
              id="cls-level"
              type="number"
              min={1}
              max={16}
              value={numericLevel}
              onChange={(e) => {
                setNumericLevel(Number(e.target.value));
                setErrors((prev) => ({ ...prev, numericLevel: '' }));
              }}
              className="tabular-nums"
              hasError={Boolean(errors.numericLevel)}
            />
          </FormField>
        </div>

        <FormField label="Academic Track" htmlFor="cls-track" hint="Optional">
          <Input
            id="cls-track"
            value={academicTrack}
            onChange={(e) => setAcademicTrack(e.target.value)}
            placeholder="e.g., Secondary Foundation, Senior Board"
          />
        </FormField>

        {!schoolClass && (
          <FormField
            label="Initial Sections"
            htmlFor="cls-sections"
            hint="Comma-separated"
          >
            <Input
              id="cls-sections"
              value={initialSectionsText}
              onChange={(e) => setInitialSectionsText(e.target.value)}
              placeholder="A, B, C"
            />
            <p className="mt-1 text-xs text-slate-500">
              You can edit room numbers, capacity, and class teachers after creation.
            </p>
          </FormField>
        )}
      </form>
    </Modal>
  );
}

interface SectionFormModalProps {
  open: boolean;
  onClose: () => void;
  schoolClass: SchoolClass | null;
  section: Section | null;
  teachers: Teacher[];
  onSave: (classId: string, payload: Omit<Section, 'id'>, editingSectionId?: string) => void;
}

export function SectionFormModal({
  open,
  onClose,
  schoolClass,
  section,
  teachers,
  onSave,
}: SectionFormModalProps) {
  const [name, setName] = useState('');
  const [roomNumber, setRoomNumber] = useState('');
  const [capacity, setCapacity] = useState(35);
  const [classTeacherId, setClassTeacherId] = useState('');
  const [errors, setErrors] = useState<FieldErrors>({});

  useEffect(() => {
    if (!open || !schoolClass) return;
    setErrors({});
    if (section) {
      setName(section.name);
      setRoomNumber(section.roomNumber);
      setCapacity(section.capacity);
      setClassTeacherId(section.classTeacherId ?? '');
    } else {
      const nextLetter = String.fromCharCode(65 + schoolClass.sections.length);
      setName(schoolClass.sections.length < 26 ? nextLetter : '');
      setRoomNumber(`R-${schoolClass.numericLevel}0${schoolClass.sections.length + 1}`);
      setCapacity(35);
      setClassTeacherId('');
    }
  }, [open, schoolClass, section]);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    if (!schoolClass) return;
    const validationErrors = validateSection(
      name,
      roomNumber,
      capacity,
      schoolClass.sections,
      section?.id
    );
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      return;
    }

    onSave(
      schoolClass.id,
      {
        name: name.trim().toUpperCase(),
        roomNumber: roomNumber.trim(),
        capacity,
        classTeacherId: classTeacherId || undefined,
      },
      section?.id
    );
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={section ? `Edit Section ${section.name}` : 'Add Section'}
      description={
        schoolClass ? `Configure section details inside ${schoolClass.name}.` : undefined
      }
      maxWidth="md"
      footer={
        <>
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" form="section-form">
            {section ? 'Save Changes' : 'Add Section'}
          </Button>
        </>
      }
    >
      <form id="section-form" onSubmit={handleSubmit} className="space-y-4" noValidate>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Section Label" htmlFor="sec-name" required error={errors.name}>
            <Input
              id="sec-name"
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                setErrors((prev) => ({ ...prev, name: '' }));
              }}
              placeholder="e.g., A, B, C"
              hasError={Boolean(errors.name)}
            />
          </FormField>

          <FormField
            label="Room Number"
            htmlFor="sec-room"
            required
            error={errors.roomNumber}
          >
            <Input
              id="sec-room"
              value={roomNumber}
              onChange={(e) => {
                setRoomNumber(e.target.value);
                setErrors((prev) => ({ ...prev, roomNumber: '' }));
              }}
              placeholder="e.g., B-204"
              className="font-mono"
              hasError={Boolean(errors.roomNumber)}
            />
          </FormField>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField
            label="Student Capacity"
            htmlFor="sec-cap"
            required
            error={errors.capacity}
          >
            <Input
              id="sec-cap"
              type="number"
              min={5}
              max={120}
              value={capacity}
              onChange={(e) => {
                setCapacity(Number(e.target.value));
                setErrors((prev) => ({ ...prev, capacity: '' }));
              }}
              className="tabular-nums"
              hasError={Boolean(errors.capacity)}
            />
          </FormField>

          <FormField label="Class Teacher" htmlFor="sec-ct" hint="Optional">
            <Select
              id="sec-ct"
              value={classTeacherId}
              onChange={(e) => setClassTeacherId(e.target.value)}
            >
              <option value="">Unassigned</option>
              {teachers.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name} ({t.teacherCode})
                </option>
              ))}
            </Select>
          </FormField>
        </div>
      </form>
    </Modal>
  );
}
