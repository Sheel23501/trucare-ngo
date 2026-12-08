# TruCare NGO — notes for Claude Code

A **new** app built phase by phase per `~/Downloads/TruCare_Phase_Plan/` (`WORKING_RULES.md`,
`PHASE_06`–`PHASE_09`, `PROGRESS_LOG.md`). This repo is the NGO product and is **separate** from
the Institutions app in `~/Documents/Mentalw`.

## Hard rules (NGO-specific)
- **No AI and no emotion detection, ever.** No Gemini, no `emotion_service`, no message scoring,
  no risk model. If a step seems to want it, it's the wrong app — stop and ask.
- **Separate Firebase project** from Institutions (never `trucare-76365`). Config comes from the
  team (see `NOTES.md`); until then, use the emulators.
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
```
Env vars go in `.env` / `.env.local` (git-ignored). Template: `.env.example`.

## Planned data model (Phase 6.3 onwards, not yet built)
`ngos`, `inviteCodes`, `kids`, `consents`, `counsellors`, `talkRequests`,
`chats/{id}/messages`, `meets/{id}` (+ `raiseHands`), `concerns`, `auditLog`.
Roles (claims): `kid`, `counsellor`, `safeguarding_lead`, `ngo_admin`, plus `ngoId` and
`consented`. Built in steps 6.3–6.4.

## Current state (step 6.1)
App shell only: a landing page (`src/pages/Landing.jsx`) that pings `GET /api/health`, and the
Express + Socket.IO server. No auth, roles, data model or real screens yet — those come in 6.3+.
See `NOTES.md`.
