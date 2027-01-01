export type NavigationSection =
  | 'dashboard'
  | 'teachers'
  | 'classes'
  | 'subjects'
  | 'assignments'
  | 'assistant'
  | 'timetable'
  | 'reports'
  | 'settings';

export type DayOfWeek =
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday'
  | 'Saturday';

export const ALL_DAYS: DayOfWeek[] = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
];

export type AvailabilityStatus = 'available' | 'unavailable';

export interface TeacherAvailabilitySlot {
  day: DayOfWeek;
  period: number; // 1-indexed
  status: AvailabilityStatus;
}

export type EntityStatus = 'active' | 'inactive';

export interface Teacher {
  id: string;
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
  unavailableDays: DayOfWeek[];
  availabilityOverrides: TeacherAvailabilitySlot[];
  status: EntityStatus;
  createdAt: string;
  updatedAt: string;
}

export type SubjectDepartment =
  | 'Mathematics'
  | 'Sciences'
  | 'Languages'
  | 'Social Studies'
  | 'Computer Science'
  | 'Arts & Humanities'
  | 'Physical Education'
  | 'Commerce';

export interface Subject {
  id: string;
  code: string;
  name: string;
  department: SubjectDepartment;
  defaultWeeklyPeriods: number;
  requiresLab: boolean;
  applicableClassIds?: string[];
  description?: string;
  status: EntityStatus;
  createdAt: string;
  updatedAt: string;
}

export interface Section {
  id: string;
  name: string;
  roomNumber: string;
  capacity: number;
  classTeacherId?: string;
}

export interface SchoolClass {
  id: string;
  name: string;
  numericLevel: number;
  academicTrack?: string;
  sections: Section[];
  createdAt: string;
  updatedAt: string;
}

export interface TeachingAssignment {
  id: string;
  classId: string;
  sectionId: string;
  subjectId: string;
  teacherId: string;
  requiredWeeklyPeriods: number;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export type ActivityEntityType =
  | 'teacher'
  | 'subject'
  | 'class'
  | 'section'
  | 'assignment'
  | 'timetable'
  | 'settings'
  | 'system';

export type ActivityAction =
  | 'created'
  | 'updated'
  | 'deleted'
  | 'generated'
  | 'exported'
  | 'reset';

export interface ActivityLog {
  id: string;
  action: ActivityAction;
  entityType: ActivityEntityType;
  entityName: string;
  summary: string;
  timestamp: string;
}

export interface SchoolSettings {
  schoolName: string;
  academicYear: string;
  schoolAddress?: string;
  schoolPhone?: string;
  principalName?: string;
  logoDataUrl?: string;
  workingDays: DayOfWeek[];
  periodsPerDay: number;
  periodDurationMinutes: number;
  schoolStartTime: string; // HH:MM 24h
  shortBreakAfterPeriod?: number;
  shortBreakDurationMinutes?: number;
  lunchBreakAfterPeriod: number;
  lunchDurationMinutes: number;
  maxConsecutivePeriodsPerTeacher: number;
  updatedAt: string;
}

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  workspaceId: string;
  role: 'admin';
  setupCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WorkspaceRecord {
  workspaceId: string;
  ownerId: string;
  schoolName: string;
  academicYear: string;
  schoolAddress?: string;
  schoolPhone?: string;
  principalName?: string;
  logoDataUrl?: string;
  setupCompleted: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface TimetableSlot {
  day: DayOfWeek;
  period: number;
  classId: string;
  sectionId: string;
  subjectId: string;
  teacherId: string;
  assignmentId?: string;
  roomNumber?: string;
}

export interface TimetableValidationIssue {
  id: string;
  severity: 'error' | 'warning';
  category: string;
  title: string;
  detail: string;
  targetSection: NavigationSection;
}

export interface TimetableOptimizationMetrics {
  totalSlotsScheduled: number;
  totalRequiredPeriods: number;
  totalTeachersScheduled: number;
  totalSectionsScheduled: number;
  teacherConflicts: number;
  sectionConflicts: number;
  availabilityViolations: number;
  maxConsecutivePeriodsObserved: number;
  maxConsecutiveLimit: number;
  consecutiveLimitExceedances: number;
  totalTeacherIdleGaps: number;
  subjectSpreadScore: number; // 0-100
  dailyBalanceScore: number; // 0-100
  penaltyBeforeOptimization: number;
  penaltyAfterOptimization: number;
  solverDurationMs: number;
  restartsUsed: number;
  optimizationMovesAccepted: number;
}

export interface TimetableVerificationReport {
  valid: boolean;
  checks: Array<{
    name: string;
    passed: boolean;
    detail: string;
  }>;
}

export interface ClassTimetableEntry {
  day: DayOfWeek;
  period: number;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  requiresLab: boolean;
  teacherId: string;
  teacherName: string;
  teacherCode: string;
  roomNumber?: string;
}

export interface ClassSectionTimetableView {
  classId: string;
  className: string;
  sectionId: string;
  sectionName: string;
  roomNumber: string;
  totalWeeklyPeriods: number;
  entries: ClassTimetableEntry[];
}

export interface TeacherTimetableEntry {
  day: DayOfWeek;
  period: number;
  classId: string;
  className: string;
  sectionId: string;
  sectionName: string;
  subjectId: string;
  subjectName: string;
  subjectCode: string;
  requiresLab: boolean;
  roomNumber?: string;
}

export interface TeacherTimetableView {
  teacherId: string;
  teacherName: string;
  teacherCode: string;
  department: string;
  maxWeeklyPeriods: number;
  totalWeeklyPeriods: number;
  entries: TeacherTimetableEntry[];
}

export interface GeneratedTimetableRecord {
  id: string;
  academicYear: string;
  weekId?: string;
  weekLabel?: string;
  generatedAt: string;
  status: 'draft' | 'published';
  workingDays: DayOfWeek[];
  periodsPerDay: number;
  selectedSectionKeys: string[];
  slots: TimetableSlot[];
  metrics: TimetableOptimizationMetrics;
  verification: TimetableVerificationReport;
  warnings: TimetableValidationIssue[];
}

export interface TimetableSolveRequest {
  workspaceOwnerId?: string;
  academicYear: string;
  weekId?: string;
  weekLabel?: string;
  selectedSectionKeys?: string[];
  settings: SchoolSettings;
  teachers: Teacher[];
  subjects: Subject[];
  classes: SchoolClass[];
  assignments: TeachingAssignment[];
}

export interface TimetableValidateResponse {
  feasible: boolean;
  errors: TimetableValidationIssue[];
  warnings: TimetableValidationIssue[];
  summary: {
    selectedSections: number;
    selectedAssignments: number;
    totalRequiredPeriods: number;
    weeklySlotsPerSection: number;
    activeTeachersInvolved: number;
  };
}

export interface TimetableSolveResponse {
  status: 'ok' | 'infeasible';
  timetable?: GeneratedTimetableRecord;
  classWiseTimetables?: ClassSectionTimetableView[];
  teacherWiseTimetables?: TeacherTimetableView[];
  errors: TimetableValidationIssue[];
  warnings: TimetableValidationIssue[];
  message: string;
}

export interface ReadinessCheckItem {
  id: string;
  label: string;
  description: string;
  passed: boolean;
  targetSection: NavigationSection;
  metricLabel: string;
}

export interface ConflictReportItem {
  id: string;
  severity: 'error' | 'warning' | 'info';
  category: string;
  title: string;
  detail: string;
  targetSection: NavigationSection;
}

export interface AssistantMessage {
  id: string;
  role: 'user' | 'assistant' | 'error' | 'system-notice';
  content: string;
  timestamp: string;
  model?: string;
  relatedSection?: NavigationSection;
  relatedLabel?: string;
}

export interface AssistantConversationTurn {
  role: 'user' | 'assistant';
  content: string;
}

export interface AssistantWorkspaceTeacher {
  name: string;
  teacherCode: string;
  department: string;
  status: EntityStatus;
  assignedPeriods: number;
  maxWeeklyPeriods: number;
  utilizationPercent: number;
  workloadStatus: TeacherWorkloadSummary['status'];
  eligibleSubjects: string[];
  eligibleClasses: string[];
  unavailableDays: DayOfWeek[];
}

export interface AssistantWorkspaceSubject {
  name: string;
  code: string;
  department: string;
  defaultWeeklyPeriods: number;
  requiresLab: boolean;
  status: EntityStatus;
}

export interface AssistantWorkspaceClass {
  name: string;
  academicTrack?: string;
  sections: Array<{
    name: string;
    roomNumber: string;
    capacity: number;
    assignedPeriods: number;
    weeklyCapacity: number;
    classTeacherName?: string;
  }>;
}

export interface AssistantWorkspaceAssignment {
  className: string;
  sectionName: string;
  subjectName: string;
  subjectCode: string;
  teacherName: string;
  requiredWeeklyPeriods: number;
}

export interface AssistantWorkspaceConflict {
  severity: ConflictReportItem['severity'];
  category: string;
  title: string;
  detail: string;
}

export interface AssistantWorkspaceContext {
  schoolName: string;
  academicYear: string;
  workingDays: DayOfWeek[];
  periodsPerDay: number;
  periodDurationMinutes: number;
  schoolStartTime: string;
  shortBreakAfterPeriod?: number;
  shortBreakDurationMinutes?: number;
  lunchBreakAfterPeriod: number;
  lunchDurationMinutes: number;
  maxConsecutivePeriodsPerTeacher: number;
  totals: {
    teachers: number;
    activeTeachers: number;
    subjects: number;
    classes: number;
    sections: number;
    assignments: number;
    totalAssignedPeriods: number;
    errorConflicts: number;
    warningConflicts: number;
    readinessPassed: number;
    readinessTotal: number;
  };
  teachers: AssistantWorkspaceTeacher[];
  subjects: AssistantWorkspaceSubject[];
  classes: AssistantWorkspaceClass[];
  assignments: AssistantWorkspaceAssignment[];
  conflicts: AssistantWorkspaceConflict[];
}

export interface AssistantStatusResponse {
  configured: boolean;
  model: string;
}

export interface AssistantChatRequest {
  workspaceOwnerId?: string;
  messages: AssistantConversationTurn[];
  workspaceContext?: AssistantWorkspaceContext;
}

export interface AssistantChatResponse {
  reply: string;
  model: string;
}

export interface AcademicSnapshot {
  version: number;
  exportedAt: string;
  teachers: Teacher[];
  subjects: Subject[];
  classes: SchoolClass[];
  assignments: TeachingAssignment[];
  activities: ActivityLog[];
  settings: SchoolSettings;
}

export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastMessage {
  id: string;
  type: ToastType;
  title: string;
  description?: string;
}

export interface FieldErrors {
  [field: string]: string;
}

export interface TeacherWorkloadSummary {
  teacherId: string;
  assignedPeriods: number;
  maxWeeklyPeriods: number;
  remainingPeriods: number;
  utilizationPercent: number;
  assignmentCount: number;
  status: 'optimal' | 'high' | 'overloaded' | 'idle';
}

export interface SectionCoverageSummary {
  classId: string;
  sectionId: string;
  assignedPeriods: number;
  weeklyCapacity: number;
  remainingPeriods: number;
  assignmentCount: number;
}
