/**
 * Live Firebase Firestore persistence contract and collection registry.
 */

export const FIRESTORE_COLLECTIONS = {
  users: 'users',
  workspaces: 'workspaces',
  settings: 'settings',
  teachers: 'teachers',
  subjects: 'subjects',
  classes: 'classes',
  sections: 'sections',
  assignments: 'teachingAssignments',
  timetables: 'timetables',
  activities: 'activities',
  assistantMessages: 'assistantMessages',
} as const;

export interface FirestoreAdapterStatus {
  configured: true;
  provider: 'Firebase Firestore (Connected)';
  collections: readonly string[];
}

export const firestoreAdapterStatus: FirestoreAdapterStatus = {
  configured: true,
  provider: 'Firebase Firestore (Connected)',
  collections: Object.values(FIRESTORE_COLLECTIONS),
};
