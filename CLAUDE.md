# TruCare NGO — notes for Claude Code

A **new** app built phase by phase per `~/Downloads/TruCare_Phase_Plan/` (`WORKING_RULES.md`,
`PHASE_06`–`PHASE_09`, `PROGRESS_LOG.md`). This repo is the NGO product and is **separate** from
the Institutions app in `~/Documents/Mentalw`.

## Hard rules (NGO-specific)
- **No AI and no emotion detection, ever.** No Gemini, no `emotion_service`, no message scoring,
  no risk model. If a step seems to want it, it's the wrong app — stop and ask.
- **Separate Firebase project** from Institutions (never `trucare-76365`): `trucare-ngo`, public
  web config built into `src/config/firebase.js` (env overrides), Admin key in the git-ignored
  `secrets/trucare-ngo-service-account.json` (never commit it; the repo is public), `.firebaserc`
  alias `live`. Emulator mode always uses
  `demo-trucare-ngo`. No Analytics (children's app). Never deploy without asking.
- Child safeguarding, consent, privacy and data retention need human/expert review. Treat
  `consents`, `concerns`, `auditLog` as server-write-only.
- One plan step per commit, message `step X.Y: short title`. Tick the box in the phase file and
  add a line to `PROGRESS_LOG.md` first. Keep `NOTES.md` current.
- Do one step at a time, in order. Read code before changing it. Verify each *Done when* yourself.
- Stop and ask before deleting outside a step's scope, changing the data model in a way that loses
  data, deploying, or anything needing a key or account. Blocked items go in `NOTES.md`
  "Waiting on the team".
- Never commit secrets or `.env` files. Use `.env.example` with empty values.

## Stack
- Frontend: React 18, Vite 6, Tailwind 3, react-router 7, react-icons, recharts.
- Backend: `server.js` — Express 5 + Socket.IO on **:4100** (Institutions server is :4000; NGO Vite
  is :5174 vs Institutions :5173, so both can run at once). Firebase Admin init in
  `server/firebaseAdmin.js` is guarded so the server boots without credentials.
- Firebase 11: Auth + Firestore. Config in `src/config/firebase.js` (env-driven; emulators when
  `VITE_USE_FIREBASE_EMULATORS=true`, project `demo-trucare-ngo`).

## Run
```bash
npm install
npm run dev        # Vite on http://localhost:5174, proxies /api -> :4100
npm run server     # node server.js on :4100
npm run build      # production build to dist/
npm run lint       # eslint
npm run emulators  # Firebase emulators (project demo-trucare-ngo)
npm run seed       # fill the running emulators with sample data
npm run test:rules # Firestore rules tests on the emulator (tests/rules.test.js, node:test)
npm run test:unit  # pure unit tests (tests/*.unit.test.js), no emulator
npm run test:server # server code against the auth+firestore emulators (tests/*.emulator.test.js)
npm run set-role -- <email|uid> <counsellor|safeguarding_lead|ngo_admin> --ngo <ngoId>  # staff claims (needs Admin)
```
Env vars go in `.env` / `.env.local` (git-ignored). Template: `.env.example`.

## Data model (step 6.3)
Defined once in `src/config/model.js` (`COLLECTIONS`, `SUBCOLLECTIONS`, `ROLES`, `AGE_BANDS`,
`ageBandFor`, etc.), shared by the frontend and the seed. Collections: `ngos` (+ `centres` array),
`inviteCodes`, `kids` (+ server-only `private/pin`), `consents` (server-write), `counsellors`, `talkRequests`,
`chats/{id}/messages`, `meets/{id}` (+ `raiseHands`, `attendance` subcollections), `concerns`
(server-write), `auditLog` (server-write). Roles (claims, set server-side only, see below):
`kid`, `counsellor`, `safeguarding_lead`, `ngo_admin`, plus `ngoId` and `consented`. Age bands:
`12-14`, `15-16`, `17-18`. Emulator config: `firebase.json` (auth :9099, firestore :8080),
`.firebaserc` (project `demo-trucare-ngo`), `firestore.rules` (step 6.4), `firestore.indexes.json`.

Seed the emulator with sample data: `npm run emulators` in one shell, then `npm run seed` in
another (`scripts/seed.js` — one NGO + two centres, two counsellors incl. a safeguarding lead,
three test kids across the age bands, plus invite codes, consents, a talk request, a 1:1 chat, a
meet with a raise-hand, a concern and an audit entry). The seed only ever targets the emulator and
is idempotent.

## Roles and rules (step 6.4)
Role = Auth custom claims, set only server-side: `server/claims.js` (`buildClaims`, pure, also
used by the seed) and `server/roles.js` (`setNgoClaims`, `setConsented`), plus
`scripts/set-role.js` for staff. Claims: `role` (`kid` | `counsellor` | `safeguarding_lead` |
`ngo_admin`), `ngoId` (every role), and for kids `consented` (strictly `true` once a guardian has
consented). A staff role claim is only given once approved. Kids' age band and assignment are read
from `kids/{uid}` (server-written), not claims. After changing claims the user must refresh their
ID token.

`firestore.rules` (tests in `tests/rules.test.js`, `npm run test:rules`):
- Every read is walled to the user's own `ngoId`. No claims → nothing.
- Kids: nothing at all until `consented == true`; then their own `kids/{uid}`, own NGO doc, own
  talk requests (and may open one for themselves), chats they're in (send as themselves), meets of
  their own age band, raise a hand in those meets, their own attendance.
- Counsellors / safeguarding leads: only kids assigned to them, their NGO's talk-request queue
  (read; claiming is server-side), chats they're in, their NGO's meets; the host alone reads
  (and may mark seen) a meet's raise-hands. A counsellor may toggle only their own `onDuty`.
- `ngo_admin`: their NGO's staff, queue, meets, consents, invite codes, audit log; no chats or kids.
- Server-only: `consents`, `concerns` (not even client-readable — read via the server so views
  are audit-logged, Phase 9), `auditLog` (NGO admins + safeguarding leads read their NGO's),
  `kids/{uid}/private/pin` (PIN hash + lockout), chats, meets, invite codes, kid profiles.
- Rules are not filters: list queries must constrain to what the user may read (talk requests by
  `ngoId`; meets by `ngoId` **and** `ageBand`; a counsellor's kids by `ngoId` and
  `assignedCounsellorId`). When adding a collection or query, add its rule and a test.

## Screens and data (step 6.5)
- Every Firestore read lives in `src/services/queries.js` (built from a `db`, so
  `tests/rules.test.js` runs the exact same queries) with thin fetchers in `src/services/ngoData.js`.
  Add a screen read there, not inline, and add it to the "screen queries" rule tests.
- `src/context/AuthContext.jsx` gives `user`, `role`, `ngoId`, `consented` from the ID token;
  `RequireRole` (`src/components/ui.jsx`) guards routes. Routes: `/kid` (kid), `/counsellor`
  (counsellor + safeguarding_lead), `/admin` (ngo_admin). `homeFor(role)` in `src/services/format.js`.
- Screens: `KidHome` (locked "waiting for guardian" screen with helplines and **no reads** until
  consented; then chats, talk requests, own-band meets, NGO helpline), `CounsellorHome` (queue,
  my kids, my chats, NGO meets, raise-hands only for meets I host), `AdminHome` (staff, invite
  codes, meets, consent count, audit log; no kids or chats). Read-only: writes come in Phases 7–9.
  Shared bits: `Shell`/`Panel`/`Row`/`useLoad` in `src/components/ui.jsx`, `ChatPreview.jsx`,
  helplines in `src/config/helplines.js`.
- Display names kids need (counsellor, meet host) are copied onto `chats.counsellorName` and
  `meets.hostName` by the server, because kids can't read staff profiles.
- **Dev sign-in (emulator only):** until real sign-in (kid PIN 7.2, counsellor email 7.5), the
  landing page lists seeded accounts when `VITE_USE_FIREBASE_EMULATORS=true`. It uses
  `server/devSignIn.js` (`GET /api/dev/accounts`, `POST /api/dev/sign-in` → custom token), which is
  registered only with `FIREBASE_AUTH_EMULATOR_HOST` set, `NODE_ENV` not production and no service
  account. Remove it once Phase 7 sign-in exists. Local run: `npm run emulators`, `npm run seed`,
  `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099 FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npm run server`,
  `VITE_USE_FIREBASE_EMULATORS=true npm run dev`.

## Joining (Phase 7)
- 7.1 invite codes: `server/invites.js` — `normaliseCode`/`codeKeyOf` (codes are stored at
  `inviteCodes/{lower-case code}`), pure `evaluateInvite` (not found / turned off / expired / used
  up / wrong role / NGO inactive, each with a plain message in `INVITE_MESSAGES`), `checkInvite`
  (read-only) and `redeemInvite(tx, code, {role, by})` which re-checks inside the caller's
  transaction and returns `apply()` to bump `uses` (call it after all tx reads). Route
  `POST /api/invites/check {code, role}` (`server/routes/invites.js`), public, 20 tries / 10 min
  per IP, returns only NGO + centre names. Join screen `/join` (`src/pages/Join.jsx`), API helper
  `src/services/api.js`.

- 7.2 kid accounts: `server/kids.js` — `checkAge` (12–18 from DOB; stores only `birthYear` +
  `ageBand`, never the DOB), `checkPin` (4–6 digits, not all-same or in a row), `joinKid` (one
  transaction: `redeemInvite`, unique `tc-NNNNN` username, `kids/{uid}` + bcrypt hash in
  `kids/{uid}/private/pin`; then the Auth user with `buildClaims({role:'kid', consented:false})`,
  undone if Auth fails) and `signInKid` (same 401 for unknown username and wrong PIN; 5 wrong →
  423 for 15 min, `nextLockState` pure; disabled Auth user → 403). Both return a Firebase custom
  token. Routes `server/routes/kids.js`: `POST /api/kids/join`, `POST /api/kids/sign-in`
  (per-IP limits are generous for shared centre Wi-Fi; the per-account lockout guards PINs).
  Screens: `/join` (code → DOB + PIN → username to write down → `/kid`), `/sign-in`
  (`src/pages/SignIn.jsx`), shared `AuthCard.jsx`, `PinInput.jsx`. Seeded kids `tc-10001..3` sign
  in with PIN `4826` (emulator only). `npm run test:server` runs emulator test files one at a time
  (they share one emulator).

- 7.3 guardian OTP consent: **blocked** on an SMS provider account (see `NOTES.md`).
- 7.4 locked mode: `server/auth.js` — `requireAuth({ roles, consent })` (Bearer ID token, revocation
  checked; `consent: true` by default keeps unconsented kids out with 403 `CONSENT_REQUIRED`; use
  `consent: false` only for routes locked mode allows, like `GET /api/me` and 7.3's consent routes)
  and `socketAuth()` on every Socket.IO connection (meets, Phase 8). Client: `RequireConsent`
  (`src/components/ui.jsx`) wraps every `/kid/*` route except `/kid`, which shows the waiting
  screen with "Check again" (`refreshClaims()` forces a new ID token to pick up the consent claim).
  `HelplinesSheet.jsx` / `HelpButton` on every kid screen and the landing page. Kid pages
  `/kid/meets` (`KidMeets.jsx`) and `/kid/chats/:chatId` (`KidChat.jsx`), read-only until Phase 8.

- 7.5 counsellor accounts: `server/staff.js` + `server/routes/staff.js` (`/api/staff/*`).
  `joinCounsellor` (public `POST /api/staff/join`): email + password, **only with a counsellor
  invite**; creates `counsellors/{uid}` with `approved: false` and claims
  `buildPendingStaffClaims` = `{ ngoId, pendingRole }` with **no role**, so the rules give nothing
  and `/counsellor` shows the empty `PendingDashboard` (`RequireRole … allowPending`). NGO admin:
  `POST /api/staff/invites` (single-use `TC-STAFF-XXXXXX`, 14 days) and
  `POST /api/staff/counsellors/:uid/approve` (role claim, then profile, then audit). Forgot PIN:
  `POST /api/staff/kids/:kidId/reset-pin` (assigned counsellor/lead, or the NGO admin) sets a
  random 6-digit temporary PIN with `mustChangePin`, clears lockout, audit-logs it; kid sign-in
  then returns `mustChangePin` → `/kid/new-pin` → `POST /api/kids/me/pin`. Audit entries via
  `server/audit.js` `writeAudit`. Staff sign in at `/staff/sign-in` (Firebase email/password,
  password-reset email); `/staff/join`. Seeded staff use password `password123`, and `cnsl-new`
  (neha@asha.test) is pending (emulator only).

## Current state (step 7.5)
Phase 6 done. Phase 7 done except 7.3 (guardian OTP), which waits on an SMS provider + DLT
registration (`NOTES.md` "Waiting on the team"). Next: Phase 8 (chat and group meets).
