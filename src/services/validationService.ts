import {
  FieldErrors,
  SchoolClass,
  SchoolSettings,
  Section,
  Subject,
  Teacher,
  TeachingAssignment,
} from '@/src/types';

export interface TeacherInput {
  teacherCode: string;
  name: string;
  email?: string;
  phone?: string;
  department: string;
  qualifications: string[];
  specializations: string[];
  eligibleSubjectIds: string[];
  eligibleClassIds: string[];
  maxWeeklyPeriods: number;
}

export function validateTeacher(
  input: TeacherInput,
  existingTeachers: Teacher[],
  editingId?: string
): FieldErrors {
  const errors: FieldErrors = {};

  const trimmedCode = input.teacherCode.trim().toUpperCase();
  if (!trimmedCode) {
    errors.teacherCode = 'Unique Teacher ID is required.';
  } else {
    const duplicate = existingTeachers.find(
      (t) => t.teacherCode.toUpperCase() === trimmedCode && t.id !== editingId
    );
    if (duplicate) {
      errors.teacherCode = `Teacher ID "${trimmedCode}" is already assigned to ${duplicate.name}.`;
    }
  }

  if (!input.name.trim()) {
    errors.name = 'Full name is required.';
  } else if (input.name.trim().length < 2) {
    errors.name = 'Name must be at least 2 characters.';
  }

  const trimmedEmail = (input.email ?? '').trim();
  if (trimmedEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
    errors.email = 'Enter a valid email address or leave blank.';
  }

  if (!input.department.trim()) {
    errors.department = 'Primary department is required.';
  }

  if (input.qualifications.length === 0) {
    errors.qualifications = 'Add at least one qualification.';
  }

  if (input.eligibleSubjectIds.length === 0) {
    errors.eligibleSubjectIds = 'Select at least one eligible subject.';
  }

  if (input.eligibleClassIds.length === 0) {
    errors.eligibleClassIds = 'Select at least one eligible class.';
  }

  if (
    !Number.isFinite(input.maxWeeklyPeriods) ||
    input.maxWeeklyPeriods < 1 ||
    input.maxWeeklyPeriods > 48
  ) {
    errors.maxWeeklyPeriods = 'Weekly periods must be between 1 and 48.';
  }

  return errors;
}

export interface SubjectInput {
  code: string;
  name: string;
  department: string;
  defaultWeeklyPeriods: number;
}

export function validateSubject(
  input: SubjectInput,
  existingSubjects: Subject[],
  editingId?: string
): FieldErrors {
  const errors: FieldErrors = {};
  const trimmedCode = input.code.trim().toUpperCase();
  const trimmedName = input.name.trim().toLowerCase();

  if (!trimmedCode) {
    errors.code = 'Subject code is required.';
  } else {
    const dupCode = existingSubjects.find(
      (s) => s.code.toUpperCase() === trimmedCode && s.id !== editingId
    );
    if (dupCode) {
      errors.code = `Code "${trimmedCode}" is already used by ${dupCode.name}.`;
    }
  }

  if (!trimmedName) {
    errors.name = 'Subject name is required.';
  } else {
    const dupName = existingSubjects.find(
      (s) => s.name.toLowerCase() === trimmedName && s.id !== editingId
    );
    if (dupName) {
      errors.name = `A subject named "${dupName.name}" already exists.`;
    }
  }

  if (!input.department.trim()) {
    errors.department = 'Subject category is required.';
  }

  if (
    !Number.isFinite(input.defaultWeeklyPeriods) ||
    input.defaultWeeklyPeriods < 1 ||
    input.defaultWeeklyPeriods > 15
  ) {
    errors.defaultWeeklyPeriods = 'Required weekly periods must be between 1 and 15.';
  }

  return errors;
}

export function validateClass(
  name: string,
  numericLevel: number,
  existingClasses: SchoolClass[],
  editingId?: string
): FieldErrors {
  const errors: FieldErrors = {};
  const trimmedName = name.trim();

  if (!trimmedName) {
    errors.name = 'Class name is required (e.g., Class 9).';
  } else {
    const dup = existingClasses.find(
      (c) => c.name.toLowerCase() === trimmedName.toLowerCase() && c.id !== editingId
    );
    if (dup) {
      errors.name = `Class "${dup.name}" already exists.`;
    }
  }

  if (!Number.isFinite(numericLevel) || numericLevel < 1 || numericLevel > 16) {
    errors.numericLevel = 'Level must be between 1 and 16.';
  }

  return errors;
}

export function validateSection(
  name: string,
  roomNumber: string,
  capacity: number,
  existingSections: Section[],
  editingSectionId?: string
): FieldErrors {
  const errors: FieldErrors = {};
  const trimmedName = name.trim();

  if (!trimmedName) {
    errors.name = 'Section name is required (e.g., A).';
  } else {
    const dup = existingSections.find(
      (s) => s.name.toLowerCase() === trimmedName.toLowerCase() && s.id !== editingSectionId
    );
    if (dup) {
      errors.name = `Section "${dup.name}" already exists in this class.`;
    }
  }

  if (!roomNumber.trim()) {
    errors.roomNumber = 'Room number is required.';
  }

  if (!Number.isFinite(capacity) || capacity < 5 || capacity > 120) {
    errors.capacity = 'Capacity must be between 5 and 120 students.';
  }

  return errors;
}

export interface AssignmentInput {
  classId: string;
  sectionId: string;
  subjectId: string;
  teacherId: string;
  requiredWeeklyPeriods: number;
}

export function validateAssignment(
  input: AssignmentInput,
  existingAssignments: TeachingAssignment[],
  teachers: Teacher[],
  editingId?: string
): FieldErrors {
  const errors: FieldErrors = {};

  if (!input.classId) errors.classId = 'Select a class.';
  if (!input.sectionId) errors.sectionId = 'Select a section.';
  if (!input.subjectId) errors.subjectId = 'Select a subject.';
  if (!input.teacherId) errors.teacherId = 'Select an eligible teacher.';

  if (
    !Number.isFinite(input.requiredWeeklyPeriods) ||
    input.requiredWeeklyPeriods < 1 ||
    input.requiredWeeklyPeriods > 15
  ) {
    errors.requiredWeeklyPeriods = 'Weekly periods must be between 1 and 15.';
  }

  if (input.classId && input.sectionId && input.subjectId) {
    const duplicate = existingAssignments.find(
      (a) =>
        a.classId === input.classId &&
        a.sectionId === input.sectionId &&
        a.subjectId === input.subjectId &&
        a.id !== editingId
    );
    if (duplicate) {
      errors.subjectId =
        'This subject is already assigned to the selected class and section. Edit the existing assignment instead.';
    }
  }

  if (input.teacherId && input.subjectId && input.classId) {
    const teacher = teachers.find((t) => t.id === input.teacherId);
    if (teacher) {
      if (!teacher.eligibleSubjectIds.includes(input.subjectId)) {
        errors.teacherId = `${teacher.name} is not marked eligible for this subject.`;
      } else if (!teacher.eligibleClassIds.includes(input.classId)) {
        errors.teacherId = `${teacher.name} is not marked eligible for this class.`;
      }
    }
  }

  return errors;
}

export function validateSettings(settings: SchoolSettings): FieldErrors {
  const errors: FieldErrors = {};

  if (!settings.schoolName.trim()) {
    errors.schoolName = 'School name is required.';
  }
  if (!settings.academicYear.trim()) {
    errors.academicYear = 'Academic year is required.';
  }
  if (settings.workingDays.length === 0) {
    errors.workingDays = 'Select at least one working day.';
  }
  if (settings.periodsPerDay < 4 || settings.periodsPerDay > 12) {
    errors.periodsPerDay = 'Daily periods must be between 4 and 12.';
  }
  if (settings.periodDurationMinutes < 25 || settings.periodDurationMinutes > 90) {
    errors.periodDurationMinutes = 'Period duration must be between 25 and 90 minutes.';
  }
  if (
    settings.lunchBreakAfterPeriod < 1 ||
    settings.lunchBreakAfterPeriod >= settings.periodsPerDay
  ) {
    errors.lunchBreakAfterPeriod = 'Lunch break must fall before the final period.';
  }
  if (
    settings.shortBreakAfterPeriod !== undefined &&
    settings.shortBreakAfterPeriod > 0 &&
    settings.shortBreakAfterPeriod >= settings.periodsPerDay
  ) {
    errors.shortBreakAfterPeriod = 'Short break must fall before the final period.';
  }
  if (settings.maxConsecutivePeriodsPerTeacher < 1 || settings.maxConsecutivePeriodsPerTeacher > 6) {
    errors.maxConsecutivePeriodsPerTeacher = 'Value must be between 1 and 6 periods.';
  }

  return errors;
}
