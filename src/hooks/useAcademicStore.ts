import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityLog,
  ConflictReportItem,
  GeneratedTimetableRecord,
  ReadinessCheckItem,
  SchoolSettings,
  Section,
  Subject,
  Teacher,
  TeacherWorkloadSummary,
  TeachingAssignment,
  ToastMessage,
  ToastType,
} from '@/src/types';
import {
  AcademicDatabaseState,
  createEmptyAcademicState,
} from '@/src/services/storage/DataRepository';
import {
  addActivityDoc,
  clearWorkspaceRecordsDocs,
  createAssignmentDoc,
  createAssignmentsBatchDocs,
  createClassDoc,
  createSubjectDoc,
  createTeacherDoc,
  deleteAssignmentDoc,
  deleteClassDoc,
  deleteSubjectDoc,
  deleteTeacherDoc,
  deleteTimetableDoc,
  loadWorkspaceState,
  saveSettingsDoc,
  saveTimetableDoc,
  updateAssignmentDoc,
  updateClassDoc,
  updateSubjectDoc,
  updateTeacherDoc,
} from '@/src/services/storage/firestoreRepository';
import {
  academicService,
  computeTeacherWorkload,
  detectSchedulingConflicts,
} from '@/src/services/academicService';
import { timetableEnginePlaceholder } from '@/src/services/timetableEngineContract';
import { downloadJsonFile, generateId } from '@/src/utils/formatters';

export interface AcademicStore {
  state: AcademicDatabaseState;
  loading: boolean;
  loadError: string | null;
  workspaceId: string;
  ownerUid: string;
  toasts: ToastMessage[];
  dismissToast: (id: string) => void;
  notify: (type: ToastType, title: string, description?: string) => void;
  metrics: {
    totalTeachers: number;
    activeTeachers: number;
    totalSubjects: number;
    totalClasses: number;
    totalSections: number;
    totalAssignments: number;
    totalAssignedPeriods: number;
    readinessItems: ReadinessCheckItem[];
    passedReadinessCount: number;
    conflicts: ConflictReportItem[];
    errorConflictCount: number;
  };
  workloadByTeacherId: Map<string, TeacherWorkloadSummary>;
  adapterInfo: { adapterName: string; isRemoteConnected: boolean };
  actions: {
    addTeacher: (payload: Omit<Teacher, 'id' | 'createdAt' | 'updatedAt'>) => void;
    updateTeacher: (
      teacherId: string,
      updates: Partial<Omit<Teacher, 'id' | 'createdAt' | 'updatedAt'>>
    ) => void;
    deleteTeacher: (teacherId: string) => void;
    addSubject: (payload: Omit<Subject, 'id' | 'createdAt' | 'updatedAt'>) => void;
    updateSubject: (
      subjectId: string,
      updates: Partial<Omit<Subject, 'id' | 'createdAt' | 'updatedAt'>>
    ) => void;
    deleteSubject: (subjectId: string) => void;
    addClass: (payload: {
      name: string;
      numericLevel: number;
      academicTrack?: string;
      initialSections?: string[];
    }) => void;
    updateClass: (
      classId: string,
      updates: { name: string; numericLevel: number; academicTrack?: string }
    ) => void;
    deleteClass: (classId: string) => void;
    addSection: (classId: string, payload: Omit<Section, 'id'>) => void;
    updateSection: (classId: string, sectionId: string, updates: Omit<Section, 'id'>) => void;
    deleteSection: (classId: string, sectionId: string) => void;
    addAssignment: (
      payload: Omit<TeachingAssignment, 'id' | 'createdAt' | 'updatedAt'>
    ) => void;
    addAssignmentsBatch: (
      items: Array<Omit<TeachingAssignment, 'id' | 'createdAt' | 'updatedAt'>>
    ) => void;
    updateAssignment: (
      assignmentId: string,
      updates: Partial<Omit<TeachingAssignment, 'id' | 'createdAt' | 'updatedAt'>>
    ) => void;
    deleteAssignment: (assignmentId: string) => void;
    updateSettings: (settings: Omit<SchoolSettings, 'updatedAt'>) => void;
    saveGeneratedTimetable: (record: GeneratedTimetableRecord) => void;
    clearGeneratedTimetable: () => void;
    exportSnapshot: () => void;
    clearAllData: () => void;
  };
}

interface UseAcademicStoreOptions {
  uid: string;
  workspaceId: string;
  onSettingsSynced?: (settings: Omit<SchoolSettings, 'updatedAt'>) => void;
}

export function useAcademicStore({
  uid,
  workspaceId,
  onSettingsSynced,
}: UseAcademicStoreOptions): AcademicStore {
  const [state, setState] = useState<AcademicDatabaseState>(() =>
    createEmptyAcademicState()
  );
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const stateRef = useRef(state);
  stateRef.current = state;

  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (type: ToastType, title: string, description?: string) => {
      const id = generateId('toast');
      setToasts((prev) => [...prev.slice(-3), { id, type, title, description }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 4500);
    },
    []
  );

  const commitState = useCallback((next: AcademicDatabaseState) => {
    stateRef.current = next;
    setState(next);
  }, []);

  // Load isolated workspace state from Cloud Firestore whenever uid/workspace changes
  useEffect(() => {
    let active = true;
    setLoading(true);
    setLoadError(null);
    setState(createEmptyAcademicState());

    loadWorkspaceState(uid, workspaceId)
      .then((loaded) => {
        if (!active) return;
        commitState(loaded);
      })
      .catch((error) => {
        if (!active) return;
        const msg =
          error instanceof Error
            ? error.message
            : 'Unable to load your school workspace from Firestore.';
        setLoadError(msg);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [uid, workspaceId, commitState]);

  const persist = useCallback(
    async (
      prev: AcademicDatabaseState,
      op: () => Promise<void>,
      activity?: ActivityLog,
      errorTitle = 'Save failed'
    ) => {
      try {
        await op();
        if (activity) {
          await addActivityDoc(uid, workspaceId, activity).catch(() => {
            // Activity log failure shouldn't revert a committed primary change.
          });
        }
      } catch (err) {
        commitState(prev);
        const msg =
          err instanceof Error
            ? err.message
            : 'Changes could not be saved to Cloud Firestore.';
        notify('error', errorTitle, msg);
      }
    },
    [uid, workspaceId, commitState, notify]
  );

  const workloadByTeacherId = useMemo(() => {
    const map = new Map<string, TeacherWorkloadSummary>();
    for (const teacher of state.teachers) {
      map.set(teacher.id, computeTeacherWorkload(teacher, state.assignments));
    }
    return map;
  }, [state.teachers, state.assignments]);

  const metrics = useMemo(() => {
    const totalSections = state.classes.reduce(
      (sum, c) => sum + c.sections.length,
      0
    );
    const totalAssignedPeriods = state.assignments.reduce(
      (sum, a) => sum + a.requiredWeeklyPeriods,
      0
    );
    const readinessItems = timetableEnginePlaceholder.evaluateReadiness({
      teachers: state.teachers,
      subjects: state.subjects,
      classes: state.classes,
      assignments: state.assignments,
      settings: state.settings,
    });
    const passedReadinessCount = readinessItems.filter((item) => item.passed).length;
    const conflicts = detectSchedulingConflicts(state);
    const errorConflictCount = conflicts.filter((c) => c.severity === 'error').length;

    return {
      totalTeachers: state.teachers.length,
      activeTeachers: state.teachers.filter((t) => t.status === 'active').length,
      totalSubjects: state.subjects.length,
      totalClasses: state.classes.length,
      totalSections,
      totalAssignments: state.assignments.length,
      totalAssignedPeriods,
      readinessItems,
      passedReadinessCount,
      conflicts,
      errorConflictCount,
    };
  }, [state]);

  const adapterInfo = useMemo(() => academicService.getAdapterInfo(), []);

  const actions = useMemo(
    () => ({
      addTeacher(payload: Omit<Teacher, 'id' | 'createdAt' | 'updatedAt'>) {
        const prev = stateRef.current;
        const { state: next, teacher } = academicService.addTeacher(prev, payload);
        commitState(next);
        notify('success', 'Teacher added', `${teacher.name} (${teacher.teacherCode})`);
        void persist(
          prev,
          () => createTeacherDoc(uid, workspaceId, teacher),
          next.activities[0],
          'Could not save teacher'
        );
      },
      updateTeacher(
        teacherId: string,
        updates: Partial<Omit<Teacher, 'id' | 'createdAt' | 'updatedAt'>>
      ) {
        const prev = stateRef.current;
        const next = academicService.updateTeacher(prev, teacherId, updates);
        const updated = next.teachers.find((t) => t.id === teacherId);
        if (!updated) return;
        commitState(next);
        notify('success', 'Teacher updated', 'Saved to your cloud workspace.');
        void persist(
          prev,
          () => updateTeacherDoc(uid, workspaceId, updated),
          next.activities[0],
          'Could not update teacher'
        );
      },
      deleteTeacher(teacherId: string) {
        const prev = stateRef.current;
        const target = prev.teachers.find((t) => t.id === teacherId);
        if (!target) return;
        const removedAssignmentIds = prev.assignments
          .filter((a) => a.teacherId === teacherId)
          .map((a) => a.id);
        const next = academicService.deleteTeacher(prev, teacherId);
        const affectedClasses = next.classes.filter((cls) =>
          prev.classes
            .find((old) => old.id === cls.id)
            ?.sections.some((s) => s.classTeacherId === teacherId)
        );
        commitState(next);
        notify(
          'info',
          'Teacher removed',
          target ? `${target.name} has been deleted.` : undefined
        );
        void persist(
          prev,
          () =>
            deleteTeacherDoc(
              uid,
              workspaceId,
              teacherId,
              affectedClasses,
              removedAssignmentIds
            ),
          next.activities[0],
          'Could not delete teacher'
        );
      },
      addSubject(payload: Omit<Subject, 'id' | 'createdAt' | 'updatedAt'>) {
        const prev = stateRef.current;
        const { state: next, subject } = academicService.addSubject(prev, payload);
        commitState(next);
        notify('success', 'Subject added', `${subject.name} (${subject.code})`);
        void persist(
          prev,
          () => createSubjectDoc(uid, workspaceId, subject),
          next.activities[0],
          'Could not save subject'
        );
      },
      updateSubject(
        subjectId: string,
        updates: Partial<Omit<Subject, 'id' | 'createdAt' | 'updatedAt'>>
      ) {
        const prev = stateRef.current;
        const next = academicService.updateSubject(prev, subjectId, updates);
        const updated = next.subjects.find((s) => s.id === subjectId);
        if (!updated) return;
        commitState(next);
        notify('success', 'Subject updated', 'Curriculum record saved.');
        void persist(
          prev,
          () => updateSubjectDoc(uid, workspaceId, updated),
          next.activities[0],
          'Could not update subject'
        );
      },
      deleteSubject(subjectId: string) {
        const prev = stateRef.current;
        const target = prev.subjects.find((s) => s.id === subjectId);
        if (!target) return;
        const removedAssignmentIds = prev.assignments
          .filter((a) => a.subjectId === subjectId)
          .map((a) => a.id);
        const next = academicService.deleteSubject(prev, subjectId);
        const affectedTeachers = next.teachers.filter((t) =>
          prev.teachers
            .find((old) => old.id === t.id)
            ?.eligibleSubjectIds.includes(subjectId)
        );
        commitState(next);
        notify(
          'info',
          'Subject removed',
          target ? `${target.name} has been deleted.` : undefined
        );
        void persist(
          prev,
          () =>
            deleteSubjectDoc(
              uid,
              workspaceId,
              subjectId,
              affectedTeachers,
              removedAssignmentIds
            ),
          next.activities[0],
          'Could not delete subject'
        );
      },
      addClass(payload: {
        name: string;
        numericLevel: number;
        academicTrack?: string;
        initialSections?: string[];
      }) {
        const prev = stateRef.current;
        const { state: next, schoolClass } = academicService.addClass(prev, payload);
        commitState(next);
        notify('success', 'Class created', schoolClass.name);
        void persist(
          prev,
          () => createClassDoc(uid, workspaceId, schoolClass),
          next.activities[0],
          'Could not create class'
        );
      },
      updateClass(
        classId: string,
        updates: { name: string; numericLevel: number; academicTrack?: string }
      ) {
        const prev = stateRef.current;
        const next = academicService.updateClass(prev, classId, updates);
        const updated = next.classes.find((c) => c.id === classId);
        if (!updated) return;
        commitState(next);
        notify('success', 'Class updated', updates.name);
        void persist(
          prev,
          () => updateClassDoc(uid, workspaceId, updated),
          next.activities[0],
          'Could not update class'
        );
      },
      deleteClass(classId: string) {
        const prev = stateRef.current;
        const target = prev.classes.find((c) => c.id === classId);
        if (!target) return;
        const sectionIds = target.sections.map((s) => s.id);
        const removedAssignmentIds = prev.assignments
          .filter((a) => a.classId === classId)
          .map((a) => a.id);
        const next = academicService.deleteClass(prev, classId);
        const affectedTeachers = next.teachers.filter((t) =>
          prev.teachers
            .find((old) => old.id === t.id)
            ?.eligibleClassIds.includes(classId)
        );
        commitState(next);
        notify('info', 'Class deleted', target.name);
        void persist(
          prev,
          () =>
            deleteClassDoc(
              uid,
              workspaceId,
              classId,
              sectionIds,
              affectedTeachers,
              removedAssignmentIds
            ),
          next.activities[0],
          'Could not delete class'
        );
      },
      addSection(classId: string, payload: Omit<Section, 'id'>) {
        const prev = stateRef.current;
        const next = academicService.addSection(prev, classId, payload);
        const updatedClass = next.classes.find((c) => c.id === classId);
        if (!updatedClass) return;
        commitState(next);
        notify('success', 'Section added', `Section ${payload.name.trim()}`);
        void persist(
          prev,
          () => updateClassDoc(uid, workspaceId, updatedClass),
          next.activities[0],
          'Could not add section'
        );
      },
      updateSection(classId: string, sectionId: string, updates: Omit<Section, 'id'>) {
        const prev = stateRef.current;
        const next = academicService.updateSection(prev, classId, sectionId, updates);
        const updatedClass = next.classes.find((c) => c.id === classId);
        if (!updatedClass) return;
        commitState(next);
        notify('success', 'Section updated', `Section ${updates.name.trim()}`);
        void persist(
          prev,
          () => updateClassDoc(uid, workspaceId, updatedClass),
          next.activities[0],
          'Could not update section'
        );
      },
      deleteSection(classId: string, sectionId: string) {
        const prev = stateRef.current;
        const next = academicService.deleteSection(prev, classId, sectionId);
        const updatedClass = next.classes.find((c) => c.id === classId);
        if (!updatedClass) return;
        const removedAssignmentIds = prev.assignments
          .filter((a) => a.classId === classId && a.sectionId === sectionId)
          .map((a) => a.id);
        commitState(next);
        notify('info', 'Section removed', 'Section and linked assignments cleared.');
        void persist(
          prev,
          async () => {
            await updateClassDoc(uid, workspaceId, updatedClass, [sectionId]);
            for (const aid of removedAssignmentIds) {
              await deleteAssignmentDoc(workspaceId, aid);
            }
          },
          next.activities[0],
          'Could not remove section'
        );
      },
      addAssignment(payload: Omit<TeachingAssignment, 'id' | 'createdAt' | 'updatedAt'>) {
        const prev = stateRef.current;
        const { state: next, assignment } = academicService.addAssignment(prev, payload);
        commitState(next);
        notify('success', 'Assignment saved', 'Added to teaching assignments list.');
        void persist(
          prev,
          () => createAssignmentDoc(uid, workspaceId, assignment),
          next.activities[0],
          'Could not save assignment'
        );
      },
      addAssignmentsBatch(
        items: Array<Omit<TeachingAssignment, 'id' | 'createdAt' | 'updatedAt'>>
      ) {
        if (items.length === 0) return;
        const prev = stateRef.current;
        const next = academicService.addAssignmentsBatch(prev, items);
        const created = next.assignments.slice(0, items.length);
        commitState(next);
        notify(
          'success',
          `${items.length} assignment${items.length === 1 ? '' : 's'} confirmed`,
          'Saved to your cloud workspace.'
        );
        void persist(
          prev,
          () => createAssignmentsBatchDocs(uid, workspaceId, created),
          next.activities[0],
          'Could not save assignments'
        );
      },
      updateAssignment(
        assignmentId: string,
        updates: Partial<Omit<TeachingAssignment, 'id' | 'createdAt' | 'updatedAt'>>
      ) {
        const prev = stateRef.current;
        const next = academicService.updateAssignment(prev, assignmentId, updates);
        const updated = next.assignments.find((a) => a.id === assignmentId);
        if (!updated) return;
        commitState(next);
        notify('success', 'Assignment updated', 'Changes saved.');
        void persist(
          prev,
          () => updateAssignmentDoc(uid, workspaceId, updated),
          next.activities[0],
          'Could not update assignment'
        );
      },
      deleteAssignment(assignmentId: string) {
        const prev = stateRef.current;
        const next = academicService.deleteAssignment(prev, assignmentId);
        commitState(next);
        notify('info', 'Assignment removed');
        void persist(
          prev,
          () => deleteAssignmentDoc(workspaceId, assignmentId),
          next.activities[0],
          'Could not delete assignment'
        );
      },
      updateSettings(settings: Omit<SchoolSettings, 'updatedAt'>) {
        const prev = stateRef.current;
        const next = academicService.updateSettings(prev, settings);
        commitState(next);
        onSettingsSynced?.(settings);
        notify('success', 'Settings saved', 'School profile and schedule policy updated.');
        void persist(
          prev,
          () => saveSettingsDoc(uid, workspaceId, settings),
          next.activities[0],
          'Could not save settings'
        );
      },
      saveGeneratedTimetable(record: GeneratedTimetableRecord) {
        const prev = stateRef.current;
        const next = academicService.saveGeneratedTimetable(prev, record);
        commitState(next);
        void persist(
          prev,
          () => saveTimetableDoc(uid, workspaceId, record),
          next.activities[0],
          'Could not save generated timetable'
        );
      },
      clearGeneratedTimetable() {
        const prev = stateRef.current;
        const next = academicService.clearGeneratedTimetable(prev);
        commitState(next);
        notify('info', 'Timetable cleared', 'Removed the saved generated schedule.');
        void persist(
          prev,
          () => deleteTimetableDoc(workspaceId),
          next.activities[0],
          'Could not clear timetable'
        );
      },
      exportSnapshot() {
        const prev = stateRef.current;
        const { snapshot, nextState } = academicService.exportSnapshot(prev);
        commitState(nextState);
        const dateTag = new Date().toISOString().slice(0, 10);
        downloadJsonFile(snapshot, `smart-timetable-snapshot-${dateTag}.json`);
        notify('success', 'Snapshot exported', 'Downloaded JSON backup file.');
        void addActivityDoc(uid, workspaceId, nextState.activities[0]).catch(() => {});
      },
      clearAllData() {
        const prev = stateRef.current;
        const preservedSettings = prev.settings;
        void clearWorkspaceRecordsDocs(uid, workspaceId, preservedSettings)
          .then((freshEmpty) => {
            commitState(freshEmpty);
            notify(
              'info',
              'Workspace cleared',
              'All records removed from your Firestore workspace.'
            );
          })
          .catch((error) => {
            notify(
              'error',
              'Could not clear workspace',
              error instanceof Error ? error.message : 'Please try again.'
            );
          });
      },
    }),
    [uid, workspaceId, commitState, notify, persist, onSettingsSynced]
  );

  return {
    state,
    loading,
    loadError,
    workspaceId,
    ownerUid: uid,
    toasts,
    dismissToast,
    notify,
    metrics,
    workloadByTeacherId,
    adapterInfo,
    actions,
  };
}
