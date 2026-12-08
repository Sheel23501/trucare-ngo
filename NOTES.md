# TruCare NGO — working notes

## What's done
- Step 6.1: separate NGO project scaffolded in its own repo (`~/Documents/trucare-ngo`, next to
  `Mentalw`). React 18 + Vite 6 + Tailwind 3 frontend (shell: `src/App.jsx`, a landing page that
  pings the server), Express 5 + Socket.IO server on :4100 with a `/api/health` route and guarded
  Firebase Admin init (`server/firebaseAdmin.js`), plus `CLAUDE.md`, `.env.example`, `.gitignore`,
  `README.md`, `eslint.config.js`. No AI, no emotion detection, no Twilio/video. Vite runs on 5174
  and the server on 4100, so the NGO app runs alongside the Institutions app (5173/4000).
  **Done-when met:** `npm run dev` and `npm run server` both start (verified).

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

## Waiting on the team
- **A separate Firebase project for the NGO app** (never the Institutions project `trucare-76365`).
  The team will create it and share the web config (apiKey, authDomain, projectId, storageBucket,
  messagingSenderId, appId) for `.env`, and a service-account JSON path for the server
  (`FIREBASE_SERVICE_ACCOUNT_PATH`, never committed). Until then, develop against the emulators
  (`npm run emulators`, `VITE_USE_FIREBASE_EMULATORS=true`).
- Enable the needed Auth providers in that project (decided alongside Phase 7 joining/consent).
