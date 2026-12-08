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

Copy `.env.example` to `.env` and fill it in, or develop against the Firebase emulators:
`npm run emulators`, `npm run seed`, start the server with `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
FIRESTORE_EMULATOR_HOST=127.0.0.1:8080 npm run server`, then `VITE_USE_FIREBASE_EMULATORS=true npm run dev`
and pick a seeded account on the landing page (dev only). See `CLAUDE.md` and `NOTES.md`.
