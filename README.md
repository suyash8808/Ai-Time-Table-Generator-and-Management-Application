# Smart Timetable – AI School Management System

A full-stack, multi-user school timetable management platform built with **React**, **TypeScript**, **Tailwind CSS**, **Express**, **Firebase (Auth & Firestore)**, and the **Google Gemini API**. Each school administrator signs in with Google to manage an isolated workspace containing faculty, subjects, classes, sections, teaching assignments, conflict-free weekly timetables, printable PDF/ZIP exports, and a workspace-aware AI scheduling assistant.

---

## Project Overview

School administrators often spend hours manually balancing teacher qualifications, room capacities, weekly subject requirements, and unavailable time slots. **Smart Timetable** centralizes academic configuration in one workspace, validates scheduling feasibility on the backend, generates conflict-free weekly timetables using a constraint-based solver, and lets administrators ask scheduling questions against their live data via Google Gemini.

Every administrator account gets its own isolated Firestore workspace (`workspaces/ws-{uid}`) protected by Firebase Authentication and strict Firestore security rules. No demo or hardcoded school data is shipped permanently—new accounts complete a guided 6-step setup wizard to configure their school from scratch.

---

## Key Features

- **Google Authentication & Isolated Workspaces**: Firebase Google Sign-In protects all application views and backend mutation routes. Each verified user gets a private profile (`users/{uid}`) and isolated school workspace (`workspaces/ws-{uid}`).
- **Guided First-Time Setup Wizard**: 6-step onboarding flow (`SetupWizard.tsx`) to configure school profile, working days, daily periods, breaks, and initial settings.
- **Faculty Management (`TeachersPage`)**: Add, edit, view, and manage teachers with employee codes, departments, qualifications, eligible subjects/classes, weekly period caps, unavailable days, and per-period availability overrides.
- **Curriculum Management (`SubjectsPage`)**: Manage subjects, course codes, departments, default weekly period counts, lab flags, and applicable classes.
- **Classes & Sections (`ClassesPage`)**: Organize grade levels, academic tracks, sections, room numbers, student capacities, and class teachers.
- **Teaching Assignments (`AssignmentsPage`)**: Map class sections, subjects, and eligible teachers with required weekly period counts and batch assignment support.
- **Constraint-Based Timetable Generator (`TimetablePage`)**: Server-side feasibility validation (`POST /api/timetable/validate`) and schedule solver (`POST /api/timetable/generate`) that prevents teacher/section clashes, respects eligibility and teacher unavailability, meets required weekly periods, and tracks workload distribution metrics.
- **Printable PDF & Bulk ZIP Exports**: Generate landscape A4 PDFs for the Master Timetable, individual Class/Section schedules, and individual Teacher schedules, or download all PDFs bundled in a single ZIP archive (`jsPDF`, `jspdf-autotable`, `JSZip`).
- **Workspace-Aware AI Scheduling Assistant (`AssistantPage`)**: Server-side integration with Google Gemini (`gemini-3.5-flash-lite`) via the `@google/genai` Interactions API. Supports multi-turn conversation history persisted per workspace in Firestore, grounded strictly in the live workspace snapshot, with structured error categorization.
- **Analytics & Conflict Reports (`DashboardPage`, `ReportsPage`)**: Interactive charts (`Recharts`) covering teacher utilization, section coverage, readiness checks, and scheduling warnings/conflicts.
- **School & Bell Schedule Settings (`SettingsPage`)**: Configure academic year, working days, period count/duration, start time, short break, lunch break, consecutive period limits, school contact details, and optional logo for PDF headers.

---

## Technology Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, TypeScript, Vite 8, Tailwind CSS 4, Lucide React, Recharts |
| **Exports** | jsPDF, jspdf-autotable, JSZip |
| **Backend** | Node.js, Express 4, `tsx` (development runner), `dotenv` |
| **Authentication & Database** | Firebase Authentication (Google Sign-In), Cloud Firestore, Firebase Admin SDK (`verifyIdToken`) |
| **AI Integration** | Google Gemini API via `@google/genai` (`gemini-3.5-flash-lite`, server-side only) |
| **Package Manager / Lockfile** | npm / Bun (`bun.lock`) |

---

## Screenshots

> Replace the placeholder paths below with captured screenshots after creating a `docs/screenshots/` directory.

| View | Screenshot Placeholder |
| --- | --- |
| **Google Sign-In Screen** | `![Login Screen](docs/screenshots/login.png)` |
| **Dashboard Overview** | `![Dashboard](docs/screenshots/dashboard.png)` |
| **Timetable Generator & Grid** | `![Timetable Generator](docs/screenshots/timetable.png)` |
| **AI Scheduling Assistant** | `![AI Assistant](docs/screenshots/assistant.png)` |
| **Teachers & Assignments** | `![Teachers Management](docs/screenshots/teachers.png)` |

---

## Project Folder Structure

```text
.
├── .env.example                        # Safe environment variable template
├── .gitignore                          # Git ignore rules (secrets, builds, caches)
├── README.md                           # Project documentation
├── bun.lock                            # Dependency lockfile
├── firebase-applet-config.json         # Firebase public web SDK configuration
├── firebase-blueprint.json             # Firestore schema blueprint
├── firestore.rules                     # Deployed Firestore security rules
├── index.html                          # HTML entry point & fonts
├── metadata.json                       # Application metadata
├── package.json                        # Scripts and dependencies
├── server.ts                           # Express server & API routes
├── tsconfig.json                       # TypeScript compiler configuration
├── vite.config.ts                      # Vite build & plugin configuration
├── server/                             # Server-side modules (never bundled to client)
│   ├── assistantService.ts             # Prompt builder & Gemini chat service
│   ├── authMiddleware.ts               # Firebase ID token verification middleware
│   ├── geminiClient.ts                 # Shared Gemini client & error classifier
│   └── timetableSolver.ts              # Validation & constraint-based solver engine
└── src/                                # React frontend application
    ├── App.tsx                         # Auth gate, onboarding gate, route orchestration
    ├── index.css                       # Tailwind CSS entry & theme styles
    ├── main.tsx                        # React root mount
    ├── components/
    │   ├── assignments/
    │   │   └── EditAssignmentModal.tsx
    │   ├── classes/
    │   │   └── ClassModals.tsx
    │   ├── onboarding/
    │   │   └── SetupWizard.tsx         # 6-step first-time school setup wizard
    │   ├── subjects/
    │   │   └── SubjectFormModal.tsx
    │   ├── teachers/
    │   │   ├── TeacherFormModal.tsx
    │   │   └── TeacherProfileModal.tsx
    │   └── ui/                         # Reusable UI primitives
    │       ├── Button.tsx
    │       ├── ConfirmDialog.tsx
    │       ├── EmptyState.tsx
    │       ├── FormControls.tsx
    │       ├── Modal.tsx
    │       ├── PageHeader.tsx
    │       └── ToastContainer.tsx
    ├── contexts/
    │   └── AuthContext.tsx             # Google Sign-In & user profile context
    ├── data/
    │   └── seedData.ts                 # Clean default schedule settings factory
    ├── hooks/
    │   └── useAcademicStore.ts         # Central workspace state & Firestore sync hook
    ├── layouts/
    │   ├── AppLayout.tsx
    │   ├── Sidebar.tsx
    │   └── TopHeader.tsx
    ├── pages/
    │   ├── AssignmentsPage.tsx
    │   ├── AssistantPage.tsx
    │   ├── ClassesPage.tsx
    │   ├── DashboardPage.tsx
    │   ├── LoginPage.tsx
    │   ├── ReportsPage.tsx
    │   ├── SettingsPage.tsx
    │   ├── SubjectsPage.tsx
    │   ├── TeachersPage.tsx
    │   └── TimetablePage.tsx
    ├── services/
    │   ├── academicService.ts          # Domain operations & section coverage helpers
    │   ├── pdfExportService.ts         # A4 PDF & bulk ZIP export generator
    │   ├── timetableApiClient.ts       # Authenticated client for solver endpoints
    │   ├── timetableEngineContract.ts  # Readiness evaluation helper & contract
    │   ├── validationService.ts        # Live conflict & warning checks
    │   ├── ai/
    │   │   └── assistantApiClient.ts   # Authenticated client for Gemini assistant API
    │   ├── database/
    │   │   ├── firebase.ts             # Firebase App, Auth, and Firestore init
    │   │   ├── firestoreContract.ts    # Firestore collection registry
    │   │   └── firestoreError.ts       # Structured Firestore error helper
    │   └── storage/
    │       ├── DataRepository.ts       # Shared repository interfaces & empty state
    │       └── firestoreRepository.ts  # Per-workspace Firestore CRUD operations
    ├── types/
    │   └── index.ts                    # Shared TypeScript interfaces
    └── utils/
        └── formatters.ts               # Period time windows & display formatters
```

---

## Backend API Endpoints

All routes are served by `server.ts`. Protected endpoints require an `Authorization: Bearer <firebase-id-token>` header with a verified Google email.

| Method | Endpoint | Auth | Description |
| --- | --- | --- | --- |
| `GET` | `/api/assistant/status` | Public | Returns `{ configured, model }` indicating whether Gemini is configured server-side. |
| `POST` | `/api/assistant/chat` | Required | Sends conversation history + live workspace snapshot to Gemini and returns the reply. |
| `POST` | `/api/timetable/validate` | Required | Checks scheduling feasibility and reports blocking issues/warnings before solving. |
| `POST` | `/api/timetable/generate` | Required | Runs the constraint-based solver and returns a conflict-free schedule (or `422` if infeasible). |

---

## Installation Instructions

### Prerequisites

- **Node.js** `>= 20` (Node 22+ recommended for running `node server.ts` directly)
- **npm** (or **Bun**)
- A **Firebase project** with Authentication (Google Sign-In) and Cloud Firestore enabled
- A **Google Gemini API key** from [Google AI Studio](https://aistudio.google.com/)

### Setup

1. Clone the repository:

   ```bash
   git clone <your-repository-url>
   cd smart-timetable-ai
   ```

2. Install dependencies:

   ```bash
   npm install
   # or with Bun:
   # bun install
   ```

3. Create your local environment file from the template:

   ```bash
   cp .env.example .env
   ```

4. Fill in `GEMINI_API_KEY` (and adjust `APP_URL` / `PORT` if needed) inside `.env`.

---

## Local Development Instructions

Start the combined Express + Vite development server:

```bash
npm run dev
```

The server listens on `http://localhost:3000` by default.

Useful scripts from `package.json`:

| Command | Description |
| --- | --- |
| `npm run dev` | Runs `tsx server.ts` (Express API + Vite SPA middleware). |
| `npm run build` | Builds the production React bundle into `dist/`. |
| `npm run preview` | Previews the static Vite build (`dist/`). |
| `npm run lint` | Runs TypeScript type checking (`tsc --noEmit`). |
| `npm run clean` | Removes `dist/` and `server.js`. |
| `npm run start` | Starts `node server.ts` (requires a runtime supporting TypeScript execution, or running via `tsx server.ts`). |

---

## Environment Variable Configuration

See [`.env.example`](.env.example) for the full template:

```env
GEMINI_API_KEY="YOUR_GEMINI_API_KEY"
APP_URL="http://localhost:3000"
PORT=3000
NODE_ENV=development
```

- **`GEMINI_API_KEY`** must remain **server-side only**. Never prefix it with `VITE_` and never commit `.env`.
- **`APP_URL`** should match the deployed origin URL.
- **`PORT`** defaults to `3000` when unset.
- **`NODE_ENV=production`** switches `server.ts` from Vite middleware to serving the built `dist/` bundle.

---

## Firebase Configuration Instructions

1. Create or select a project in the [Firebase Console](https://console.firebase.google.com/).
2. Enable **Authentication → Sign-in method → Google**.
3. Add your local (`localhost`) and production domain(s) under **Authentication → Settings → Authorized domains**.
4. Create a **Cloud Firestore** database (standard mode). If using a named database rather than `(default)`, set its ID in `firebase-applet-config.json` under `firestoreDatabaseId`.
5. Update `firebase-applet-config.json` with your Firebase Web App credentials:
   - `projectId`, `appId`, `apiKey`, `authDomain`, `firestoreDatabaseId`, `storageBucket`, `messagingSenderId`, `oAuthClientId`.
   - Note: `firebase-applet-config.json` contains **public web SDK identifiers** (not private admin keys). Still, restrict your Firebase Web API key in Google Cloud Console by HTTP referrer to your allowed domains.
6. Deploy the Firestore security rules in `firestore.rules`:

   ```bash
   firebase deploy --only firestore:rules
   ```

7. **Never commit** Firebase Admin service account JSON files (`serviceAccountKey.json`, `*-adminsdk-*.json`). The backend uses `firebase-admin` with `projectId` only to verify ID tokens (`verifyIdToken`).

---

## Gemini API Configuration Instructions

1. Generate an API key in [Google AI Studio](https://aistudio.google.com/).
2. Set `GEMINI_API_KEY` in your local `.env` file or your hosting platform's secret manager.
3. The server (`server/geminiClient.ts`) initializes `@google/genai` with `gemini-3.5-flash-lite` and routes all chat requests through `POST /api/assistant/chat`.
4. Verify configuration after starting the server:

   ```bash
   curl http://localhost:3000/api/assistant/status
   ```

   Expected response when configured:

   ```json
   { "configured": true, "model": "gemini-3.5-flash-lite" }
   ```

5. Free Tier API keys have rate limits; if a model hits HTTP `429`, the assistant reports **API quota exceeded** clearly without exposing any secret values.

---

## Deployment Instructions

1. Build the frontend bundle:

   ```bash
   npm run build
   ```

2. Configure environment variables on your hosting platform (e.g., Google Cloud Run, Render, Railway, or a Node.js VM):
   - `NODE_ENV=production`
   - `PORT=3000` (or platform-provided port)
   - `APP_URL=<your-production-url>`
   - `GEMINI_API_KEY=<your-server-side-secret>`
3. Start the production server:

   ```bash
   npx tsx server.ts
   ```

   *(On Node.js versions with native TypeScript execution support, `npm start` runs `node server.ts` directly.)*
4. Ensure your production domain is added to **Firebase Authentication → Authorized domains** and your **Google Cloud OAuth Authorized JavaScript origins**.
5. Ensure `firestore.rules` is deployed to the target Firebase project.

---

## Security Notes

- **Server-side AI secrets**: `GEMINI_API_KEY` is read exclusively from `process.env` in `server/geminiClient.ts` and is never exposed to the browser bundle, API responses, or error logs. Error sanitization redacts accidental key patterns (`AIza...`, `key=...`).
- **Authenticated API endpoints**: `/api/assistant/chat`, `/api/timetable/validate`, and `/api/timetable/generate` require a verified Firebase ID token via `server/authMiddleware.ts` and reject unverified emails or mismatched `workspaceOwnerId` values.
- **Strict Firestore isolation**: `firestore.rules` defaults to deny-all and restricts all reads and writes to the authenticated, email-verified workspace owner (`ws-{uid}`) with field-level schema validation.
- **Public vs. private Firebase config**: `firebase-applet-config.json` contains public Firebase Web SDK configuration only. Private service account credentials are blocked by `.gitignore` and never stored in this repository.
- **Input & payload safety**: Express limits JSON payloads to `1mb`, PDF/ZIP export filenames are sanitized, and all UI text uses safe React bindings (no `dangerouslySetInnerHTML` or raw HTML injection).
- **Recommended manual hardening before public release**:
  - Restrict the Firebase Web API key in Google Cloud Console by HTTP referrer to your allowed domains.
  - Monitor Gemini API quota and billing alerts in Google AI Studio.
  - Add rate limiting middleware if exposing the server to high public traffic.

---

## Future Improvements

- Drag-and-drop manual timetable adjustments with real-time clash highlighting.
- Multi-term / semester schedule archives and comparison views.
- Dedicated room/lab resource conflict tracking (for concurrent lab bookings).
- Automated unit and integration tests for the constraint solver and API routes.
- CSV/Excel bulk import for teachers, subjects, and class sections.
- Server-side rate limiting and structured request logging for production scale.
- Role-based read-only views for teachers and students.

---

## License

Add your preferred license file (e.g., `MIT`) before making this repository public.
