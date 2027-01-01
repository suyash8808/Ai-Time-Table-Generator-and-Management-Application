import { SchoolSettings } from '@/src/types';

/**
 * Clean default schedule settings for a brand-new school workspace.
 * No sample/demo teachers, subjects, classes, sections, or assignments exist.
 */
export function createDefaultSettings(): SchoolSettings {
  return {
    schoolName: '',
    academicYear: '2026–2027',
    workingDays: ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday'],
    periodsPerDay: 8,
    periodDurationMinutes: 45,
    schoolStartTime: '08:00',
    lunchBreakAfterPeriod: 4,
    lunchDurationMinutes: 35,
    maxConsecutivePeriodsPerTeacher: 3,
    updatedAt: new Date().toISOString(),
  };
}
