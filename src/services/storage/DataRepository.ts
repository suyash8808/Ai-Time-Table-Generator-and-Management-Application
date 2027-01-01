import {
  ActivityLog,
  GeneratedTimetableRecord,
  SchoolClass,
  SchoolSettings,
  Subject,
  Teacher,
  TeachingAssignment,
} from '@/src/types';
import { createDefaultSettings } from '@/src/data/seedData';

export interface AcademicDatabaseState {
  teachers: Teacher[];
  subjects: Subject[];
  classes: SchoolClass[];
  assignments: TeachingAssignment[];
  activities: ActivityLog[];
  settings: SchoolSettings;
  generatedTimetable?: GeneratedTimetableRecord | null;
}

export function createEmptyAcademicState(
  settings?: SchoolSettings
): AcademicDatabaseState {
  return {
    teachers: [],
    subjects: [],
    classes: [],
    assignments: [],
    activities: [],
    settings: settings ? { ...settings } : createDefaultSettings(),
    generatedTimetable: null,
  };
}
