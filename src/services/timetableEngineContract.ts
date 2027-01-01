import {
  GeneratedTimetableRecord,
  ReadinessCheckItem,
  SchoolClass,
  SchoolSettings,
  Subject,
  Teacher,
  TeachingAssignment,
} from '@/src/types';

/**
 * Contract for the future timetable generation engine.
 * This release deliberately does NOT implement generation or AI scheduling.
 */
export interface TimetableEngineContract {
  readonly isEngineConnected: boolean;
  readonly engineLabel: string;
  evaluateReadiness(params: {
    teachers: Teacher[];
    subjects: Subject[];
    classes: SchoolClass[];
    assignments: TeachingAssignment[];
    settings: SchoolSettings;
  }): ReadinessCheckItem[];
  generateTimetable(): Promise<GeneratedTimetableRecord>;
}

export const timetableEnginePlaceholder: TimetableEngineContract = {
  isEngineConnected: false,
  engineLabel: 'Not Connected (Planned Integration)',

  evaluateReadiness({ teachers, subjects, classes, assignments, settings }) {
    const activeTeachers = teachers.filter((t) => t.status === 'active');
    const activeSubjects = subjects.filter((s) => s.status === 'active');
    const totalSections = classes.reduce((sum, c) => sum + c.sections.length, 0);

    const assignedByTeacher = new Map<string, number>();
    for (const asg of assignments) {
      assignedByTeacher.set(
        asg.teacherId,
        (assignedByTeacher.get(asg.teacherId) ?? 0) + asg.requiredWeeklyPeriods
      );
    }

    const overloadedCount = teachers.filter(
      (t) => (assignedByTeacher.get(t.id) ?? 0) > t.maxWeeklyPeriods
    ).length;

    const sectionIdsWithAssignments = new Set(assignments.map((a) => a.sectionId));
    const weeklySlotCapacity = settings.workingDays.length * settings.periodsPerDay;

    return [
      {
        id: 'req-teachers',
        label: 'Faculty directory configured',
        description: 'At least one active teacher with eligibility rules and weekly capacity.',
        passed: activeTeachers.length > 0,
        targetSection: 'teachers',
        metricLabel: `${activeTeachers.length} active`,
      },
      {
        id: 'req-subjects',
        label: 'Subject catalog configured',
        description: 'Active curriculum subjects with codes and default weekly periods.',
        passed: activeSubjects.length > 0,
        targetSection: 'subjects',
        metricLabel: `${activeSubjects.length} active`,
      },
      {
        id: 'req-classes',
        label: 'Classes and sections created',
        description: 'Grade levels and room-assigned sections ready for scheduling.',
        passed: classes.length > 0 && totalSections > 0,
        targetSection: 'classes',
        metricLabel: `${classes.length} classes · ${totalSections} sections`,
      },
      {
        id: 'req-assignments',
        label: 'Teaching assignments mapped',
        description: 'Pairs of class sections, subjects, and eligible teachers defined.',
        passed: assignments.length > 0 && sectionIdsWithAssignments.size > 0,
        targetSection: 'assignments',
        metricLabel: `${assignments.length} mapped`,
      },
      {
        id: 'req-capacity',
        label: 'No faculty overload conflicts',
        description: 'Every teacher stays within their maximum weekly period limit.',
        passed: overloadedCount === 0,
        targetSection: 'teachers',
        metricLabel: overloadedCount === 0 ? 'Balanced' : `${overloadedCount} overloaded`,
      },
      {
        id: 'req-bell-schedule',
        label: 'Working week structure set',
        description: 'Working days, daily periods, and break intervals configured in settings.',
        passed: settings.workingDays.length > 0 && weeklySlotCapacity > 0,
        targetSection: 'settings',
        metricLabel: `${weeklySlotCapacity} slots/week`,
      },
    ];
  },

  async generateTimetable(): Promise<GeneratedTimetableRecord> {
    throw new Error(
      'Timetable generation engine is not connected yet. This module is prepared for future backend and AI engine integration.'
    );
  },
};
