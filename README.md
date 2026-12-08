# TruCare NGO

Child-safeguarding mental-health app for NGO partner centres. **Separate** from the
TruCare Institutions app, with a **separate Firebase project**, and with **no AI and no
emotion detection**.

## Stack
- Frontend: React 18, Vite 6, Tailwind 3, react-router 7, react-icons, recharts.
- Backend: `server.js` — Express 5 + Socket.IO on port **4100** (Institutions uses 4000).
- Firebase 11: Auth + Firestore (own project).

## Run
```bash
npm install
npm run dev      # Vite on http://localhost:5174, proxies /api -> :4100
npm run server   # node server.js on :4100 (Socket.IO + API)
npm run build    # production build to dist/
npm run lint     # eslint
npm run test:rules  # Firestore rules tests (emulator)
npm run test:unit   # unit tests
```

## Setup after cloning (real Firebase project `trucare-ngo`)
1. `npm install`
2. **Web app:** nothing to do. The public web config for `trucare-ngo` is built into
   `src/config/firebase.js`, so `npm run dev` connects straight away (a `.env` can override it).
3. **Server:** get the Firebase Admin key file **privately** from the project owner (never from
   GitHub, never commit it) and save it as `secrets/trucare-ngo-service-account.json`. The
   `secrets/` folder is git-ignored and the server finds the key there by itself.
   (Or point `FIREBASE_SERVICE_ACCOUNT_PATH` in `.env` at it.) Without it the server still
   starts, but kid sign-in, joining and staff actions don't work.
4. `npm run server` and `npm run dev`, open http://localhost:5174. The server log should say
   `project trucare-ngo (service account file; admin APIs available)`.

You also need to be a member of the Firebase project to see it in the console (the owner adds you
under Project settings → Users and permissions).

## Local development with the emulators
Needs Java 11+ and the Firebase CLI (`npm i -g firebase-tools`). Emulator mode never uses the
real project or the key, even if they are set up.
`npm run emulators`, `npm run seed`, start the server with `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npm run server`, then `VITE_USE_FIREBASE_EMULATORS=true npm run dev`
and pick a seeded account on the landing page (dev only). See `CLAUDE.md` and `NOTES.md`.
