# TruCare NGO — working notes

## What's done
- Step 6.1: separate NGO project scaffolded in its own repo (`~/Documents/trucare-ngo`, next to
  `Mentalw`). React 18 + Vite 6 + Tailwind 3 frontend (shell: `src/App.jsx`, a landing page that
  pings the server), Express 5 + Socket.IO server on :4100 with a `/api/health` route and guarded
  Firebase Admin init (`server/firebaseAdmin.js`), plus `CLAUDE.md`, `.env.example`, `.gitignore`,
  `README.md`, `eslint.config.js`. No AI, no emotion detection, no Twilio/video. Vite runs on 5174
  and the server on 4100, so the NGO app runs alongside the Institutions app (5173/4000).
  **Done-when met:** `npm run dev` and `npm run server` both start (verified).

- Step 6.3: data model + seed. Collection names/roles/age bands defined once in
  `src/config/model.js` and used by the seed. Collections created: `ngos` (with a `centres` array),
  `inviteCodes`, `kids`, `consents` (server-write), `counsellors`, `talkRequests`,
  `chats/{id}/messages`, `meets/{id}` (+ `raiseHands`, `attendance` subcollections), `concerns`
  (server-write), `auditLog` (server-write). Emulator config added: `firebase.json`, `.firebaserc`
  (`demo-trucare-ngo`), `firestore.indexes.json`, and a **locked deny-all** `firestore.rules`
  (real role-based rules + tests are step 6.4; the seed uses the Admin SDK which bypasses rules).
  `scripts/seed.js` (`npm run seed`) fills the emulator with one NGO, two centres, two counsellors
  (one `safeguarding_lead`), three test kids across the three age bands (two consented, one not),
  invite codes, consents, a talk request, a 1:1 chat with messages, a scheduled meet + a private
  raise-hand, a safeguarding concern and an audit entry. The script targets the emulator only
  (defaults the emulator hosts, refuses if real creds are set without one) and is idempotent.
  Privacy choices in the seed: kids store `ageBand` + `birthYear` (not full DOB), `pinHash` is null
  (set at join, 7.2), guardian phone is masked on the consent record. **Done-when verified:**
  `npm run seed` fills every collection (counts logged), re-running is clean; lint + build pass.

- Step 6.4: roles and rules. Claims `role` (`kid`/`counsellor`/`safeguarding_lead`/`ngo_admin`),
  `ngoId`, and `consented` for kids, built by `server/claims.js` (pure; validates role and NGO id,
  `consented` strictly `true`) and written only server-side (`server/roles.js` `setNgoClaims`,
  `setConsented` — claim first, then the copy on `kids/{uid}`; `scripts/set-role.js` for staff).
  The seed now uses `buildClaims`. `firestore.rules` replaces the deny-all: everything walled to
  the user's NGO; kids get nothing until consented, then only their own data and their age band's
  meets; counsellors only their assigned kids and their NGO's queue; raise-hands readable only by
  the meet's host; `consents`/`concerns`/`auditLog` server-write only. **Data-model change (no data
  lost):** `pinHash`, `failedAttempts`, `lockedUntil` moved from `kids/{uid}` (readable by the kid
  and their counsellor; a short-PIN hash is easy to brute-force) to server-only
  `kids/{uid}/private/pin`. Seed audit entries now carry `ngoId`. **Done-when verified:**
  `npm run test:rules` 65/65 pass, including "kid A can't read kid B" and an "unconsented kid sees
  nothing" suite; mutation-checked (dropping the own-uid check or the consent check makes those
  tests fail). `npm run test:unit` 5/5, seed + `setConsented` + `set-role` checked on the emulators,
  lint clean, build passes.

- Step 7.5: counsellor accounts. Email + password accounts made only with a counsellor invite
  (`POST /api/staff/join`); a new counsellor is **pending**: claims `{ ngoId, pendingRole }` and no
  role, so the 6.4 rules give them nothing (the rule "a staff role claim means approved" holds),
  and `/counsellor` shows an empty dashboard with "Check again". The NGO admin makes single-use
  staff invite codes and approves pending counsellors from the admin home (role claim first, then
  the profile, then an audit entry). Forgot PIN: an assigned counsellor/lead or the NGO admin
  issues a one-time 6-digit temporary PIN (told to the kid in person, never by SMS); it clears any
  lockout, is audit-logged, and the kid must choose a new PIN at the next sign-in. Staff sign-in
  page with a password-reset email. Also fixed (7.2): if making a kid's Auth user fails after the
  invite was used, the use is now given back. **Done-when verified:** browser 24/24 — a new
  counsellor joins with an admin-made code (a kid code is refused) and sees an empty dashboard
  (four "Available after approval" panels, no data, no denied reads, sent away from `/admin`);
  the seeded pending counsellor sees the same; the admin approves, it shows in the audit log, and
  "Check again" opens the real dashboard; a counsellor resets an assigned kid's PIN, the old PIN
  stops working, the temporary PIN forces a new PIN, and the new PIN works. `test:server` 48/48,
  `test:rules` 77/77 (pending counsellor: every dashboard query fails, can't go on duty or
  approve themselves), `test:unit` 18/18; earlier browser suites pass; lint + build pass.

- Step 7.4: locked mode. Server: `server/auth.js` verifies Firebase ID tokens (revocation checked)
  for routes (`requireAuth`, unconsented kids get 403 `CONSENT_REQUIRED` unless a route opts out)
  and for every Socket.IO connection (`socketAuth`, so Phase 8 meet rooms refuse unconsented kids);
  `GET /api/me` works in locked mode. Client: every kid page but the waiting screen sits behind
  `RequireConsent`; the waiting screen has a "Check again" button that refreshes the ID token to
  pick up consent (what 7.3 will set); a Help button opens the helplines sheet on every kid screen
  and the landing page; thin read-only `/kid/meets` and `/kid/chats/:id` pages so there is
  something to lock. Firestore rules (6.4) already deny an unconsented kid everything.
  **Done-when verified:** browser 19/19 — an unconsented kid opening `/kid/meets`, a chat,
  `/counsellor` or `/admin` is sent back to the waiting screen, makes no denied reads, can open
  the helplines sheet, "Check again" says not yet, and once consent is set the same session opens
  up; a consented kid opens meets and their chat, but not someone else's chat. `test:server` 36/36
  (HTTP: locked kid refused, consented kid and counsellor allowed, roles enforced, bad/no token
  refused; sockets: locked kid, no token and revoked sessions refused). Earlier browser suites
  still pass; lint + build pass.

- Step 7.2: kid account and PIN sign-in. `server/kids.js` + `POST /api/kids/join` /
  `POST /api/kids/sign-in`. Join checks age 12–18 from the DOB (stores only `birthYear` + age band),
  checks the PIN (4–6 digits, not 0000/1234-style), and in one transaction uses the invite and
  creates `kids/{uid}` with a unique `tc-NNNNN` username and a bcrypt (`bcryptjs`, cost 10) hash in
  the server-only `kids/{uid}/private/pin`; then the Auth user with kid claims (`consented: false`),
  rolled back if Auth fails. Sign-in returns a Firebase custom token; unknown username and wrong
  PIN get the same answer; 5 wrong PINs lock the account for 15 min (even the right PIN is refused
  until then); disabled accounts are refused. Screens `/join` (code → DOB + PIN → "write down your
  username" → locked home) and `/sign-in`. Per-IP limits are generous (join 60/h, sign-in 100/10 min)
  because a class joins from one centre's Wi-Fi. Seeded kids now have PIN `4826` (emulator only).
  **Done-when verified:** browser 15/15 — a kid joins (11-year-old, mismatched and easy PINs
  refused first with no account or code use), sees the username, lands on the locked screen, logs
  out, is refused with a wrong PIN, logs back in with username + PIN; 5 wrong PINs pause the
  account and the right PIN is refused while paused. `test:server` 27/27 (join, age bounds, no DOB
  stored, bcrypt hash, invite use, unique usernames, same answer for wrong PIN / unknown user,
  lockout + unlock after 15 min, disabled account, IP limit); `test:unit` 17/17; 7.1 and 6.5
  browser suites still pass; lint + build pass.

- Step 7.1: invite codes. `server/invites.js` checks a code exists, is active, not expired, has
  uses left, matches the account type and the NGO is active, with a plain message for each;
  `redeemInvite` re-checks and uses one up inside the joining transaction (7.2/7.5), so a race for
  the last use has one winner. Public `POST /api/invites/check` (rate-limited 20 / 10 min per IP
  against code guessing; returns only NGO and centre names; checking never uses a code up). Join
  screen `/join` with a link from the landing page. Seed adds expired / used-up / turned-off codes;
  the admin list now labels those states. Also fixed a kid-home race where "no meets for your age"
  flashed before the profile loaded. **Done-when verified:** `npm run test:server` 13/13 on the
  emulators (each bad code rejected with its message and status, staff code only as a counsellor
  invite, checking doesn't consume, redeem increments, 3 racing redeems of a 1-use code → exactly
  one wins); browser 9/9 on `/join` (five bad codes show their message, a loosely typed good code
  shows NGO + centre); `test:unit` 10/10; 6.5 browser suite 44/44; lint + build pass.

- Step 6.5: replace mock data. The prototype's `src/ngo/data/mock.js` never existed (built from
  scratch, 6.1), so nothing imports mock data; instead this step built the base screens on
  Firestore that Phases 7–9 extend. All reads in `src/services/queries.js` / `ngoData.js`; auth
  context with claims; role-guarded routes `/kid`, `/counsellor`, `/admin`. Kid home (locked
  screen with helplines and no reads until consented; chats with messages, talk requests,
  own-age-band meets, NGO helpline), counsellor home (NGO queue without names of unassigned kids,
  my kids, my chats, NGO meets, raise-hand count only for meets I host), NGO admin home (staff,
  invite codes, meets, consent count, audit log). Seed now copies `counsellorName`/`hostName` onto
  chats/meets, adds a 12-14 meet and an NGO admin (`admin-asha`). Temporary emulator-only dev
  sign-in (`server/devSignIn.js` + landing panel). **Done-when verified:** no `mock` import
  anywhere; `npm run test:rules` 74/74 (new "screen queries" suite runs the screens' exact
  queries as each role); browser test 43/43 on the emulators (each role sees the right data, a
  13-year-old and a 15-year-old each see only their band's meet, the unconsented kid sees the
  locked screen and makes no denied reads, wrong-role routes redirect, no permission errors);
  dev routes 404 in production / without the emulator / with a service account; lint clean,
  build passes.

- Step 6.2: topic groups. The plan's step 6.2 is about removing the prototype's `Groups.jsx` /
  `GroupFeed.jsx` (community "topic groups"), which the report does not include. Because we built
  from scratch (6.1), **those screens were never created** — so the "default is to remove them"
  outcome already holds, and the app matches the report (no topic groups). Phase 8's *group meets*
  (counsellor-hosted sessions with raise-hands) are a different, planned feature and are unaffected.
  **If the team wants open topic groups, they must be added to the report first** (then built).

## Decisions
- **Scaffolded from scratch** (team decision, 2026-12-08): the NGO prototype the plan named,
  `trucare-ngo-frontend.zip`, was not on the machine (the audit flagged this too). Rather than
  wait, we built a fresh minimal NGO frontend/server from the plan's data model. If the real
  prototype turns up later, reconcile the UI with it.
- Ports chosen to avoid clashing with the Institutions app: Vite 5174, server 4100.
- Emulator project id for local dev: `demo-trucare-ngo`.
- Step 6.4 access choices (please review with the safeguarding lead): concerns are not readable
  by any client, not even the safeguarding lead — they go through the server so every view is
  written to `auditLog` (Phase 9). Safeguarding leads see kid profiles only when assigned, like
  counsellors. Kids can't read counsellor profiles (they hold staff emails); names shown to kids
  should be copied onto chats/meets by the server. Meets, chats and talk-request claiming are
  server-written for now; Phase 8 may open meet scheduling to hosts.
- Dev sign-in (6.5) is a stop-gap to view screens on the emulator before Phase 7. It can only mint
  tokens when the Auth emulator is configured, outside production and without a service account.
  Remove `server/devSignIn.js` and `src/components/DevSignIn.jsx` once 7.2/7.5 sign-in works.
- Helplines (`src/config/helplines.js`: Childline 1098, Emergency 112) need the NGO to confirm.
- Kid PINs (7.2): 4–6 digits with trivial ones refused. With the 5-try / 15-minute lockout a
  4-digit PIN takes weeks to guess online; please confirm 4 digits is acceptable for 12-year-olds,
  or require 6. Forgot-PIN reset is by a counsellor/admin (7.5), not SMS.
- Age bands (7.2) are set at join from the age; only the birth year is kept, so a later job that
  moves kids up a band as they age can only be approximate (±1 year). Decide before 8.3 whether
  that's fine or whether to keep the birth month too.
- `npm audit` reports high-severity advisories in `@grpc/grpc-js` (via firebase) and `ws` (via
  socket.io); the fixes need major-version bumps, so they're left for a dependency-update step.
- Counsellor emails (7.5) aren't verified before approval; the NGO admin approving a person they
  invited is the check. If the team wants email verification too, add it before launch.
- The dev sign-in (6.5) is no longer needed now that kids (7.2) and staff (7.5) can sign in for
  real; it's still emulator-only. Remove it (and switch the 6.5 browser test to real sign-in) when
  the team is happy.

## Waiting on the team
- **Firebase project `trucare-ngo`** (2026-12-09): created; the web config is in the local,
  git-ignored `.env` (the API key was checked against Google). `.firebaserc` has alias
  `live` → `trucare-ngo`; `default` stays `demo-trucare-ngo` for the emulators, and emulator mode
  always uses `demo-trucare-ngo` (frontend and server) even with the real id in `.env`.
  Sharing (repo is public on GitHub): the web config is built into `src/config/firebase.js` as
  the default (public by design; protected by the rules, which are live — an anonymous read is
  refused), so a clone needs no `.env`. The service-account key is **never committed**: it lives
  in the git-ignored `secrets/trucare-ngo-service-account.json`, found by default
  (`FIREBASE_SERVICE_ACCOUNT_PATH` overrides), and is shared with teammates privately. Checked
  with a read-only Auth call and a signed custom token. When emulator hosts are set, `server/firebaseAdmin.js` uses the emulators and never
  loads the key, and the dev sign-in now keys off that (`adminOnEmulators()`), not off the env var.
  The key was shared in a chat session; rotate it if that is a concern.
  Still needed: **restrict the web API key** by HTTP referrer in Google
  Cloud; **deploy `firestore.rules` + indexes** to `trucare-ngo` (ask before deploying). Firebase's
  console snippet includes Analytics (`measurementId`); it is deliberately **not** wired in,
  because the app is used by children. Turn it on only after a privacy/safeguarding review.
- Enable **Email/Password** sign-in in that project (staff, 7.5); kids use custom tokens (7.2),
  which need no provider. Customise the password-reset email template and sender in the console.
- **Custom-token signing in production (7.2):** kid sign-in issues Firebase custom tokens. On the
  real project the server needs a service account that can sign them (a service-account JSON via
  `FIREBASE_SERVICE_ACCOUNT_PATH`, or the "Service Account Token Creator" role if using ADC).
- **Step 7.3 guardian OTP consent is blocked** until the team provides an SMS route. Needed:
  1. A decision: Twilio Verify or MSG91 (MSG91 is usually cheaper and simpler for India-only).
  2. The account and its credentials, put in `.env` on the server only (never committed):
     Twilio — Account SID, Auth Token (or API key + secret), Verify Service SID;
     MSG91 — auth key, OTP template ID, sender ID.
  3. India DLT registration (required for SMS to Indian numbers): the NGO's entity (PE) ID, an
     approved sender ID/header, and the OTP message approved as a DLT template in **English and
     Hindi**. The text must say the guardian will never see the child's chats. Please have the
     Hindi and English wording reviewed (safeguarding/legal) before registering it.
  4. A test phone number to confirm the Done-when ("a real phone gets the SMS").
  Once those exist: OTP send/verify routes (resend after 60 s, max 5 per day), a `consents`
  record, and `setConsented(uid, true)` (already in `server/roles.js`); the waiting screen's
  "Check again" (7.4) then opens the account.
