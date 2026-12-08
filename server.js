// TruCare NGO server (Phase 6, step 6.1): Express 5 + Socket.IO + firebase-admin.
// Runs on :4100 (the Institutions server uses :4000). NO AI and NO emotion detection here.
// Claims are set server-side (server/roles.js, 6.4); real API routes come with Phases 7–9.
import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import rateLimit from 'express-rate-limit';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { Server as SocketIOServer } from 'socket.io';
import { describeAdmin, adminApisAvailable } from './server/firebaseAdmin.js';
import { registerDevSignIn } from './server/devSignIn.js';
import { invitesRouter } from './server/routes/invites.js';
import { kidsRouter } from './server/routes/kids.js';
import { requireAuth, socketAuth } from './server/auth.js';
import { staffRouter } from './server/routes/staff.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 4100;

// CORS: the NGO frontend (5174) plus any extra origins from ALLOWED_ORIGINS.
const localhost = ['http://localhost:5174', 'http://127.0.0.1:5174'];
const allowed = new Set([...localhost, ...String(process.env.ALLOWED_ORIGINS || '').split(',').map((s) => s.trim()).filter(Boolean)]);

const app = express();
app.use(cors({ origin: (origin, cb) => cb(null, !origin || allowed.has(origin)) }));
app.use(express.json({ limit: '1mb' }));

app.use('/api', rateLimit({ windowMs: 60_000, max: 120, standardHeaders: true, legacyHeaders: false }));

// Health check — used by the frontend shell to confirm the server is up.
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', service: 'trucare-ngo', adminApis: adminApisAvailable() });
});

// Invite codes (step 7.1): public check, tightly rate-limited.
app.use('/api/invites', invitesRouter());
// Kid join + PIN sign-in (step 7.2): public, rate-limited, per-account lockout.
app.use('/api/kids', kidsRouter());
// Counsellor accounts, staff invites, approval and PIN resets (step 7.5).
app.use('/api/staff', staffRouter());

// Who am I (step 7.4): lets a kid in locked mode see their own status; works before consent.
app.get('/api/me', requireAuth({ consent: false }), (req, res) => {
  const { uid, role, ngoId, consented } = req.user;
  res.json({ uid, role, ngoId, consented });
});

// DEV ONLY: emulator sign-in until real sign-in lands in Phase 7 (never registered in production).
const devSignIn = registerDevSignIn(app);

// Serve the built frontend in production.
const dist = path.join(__dirname, 'dist');
app.use(express.static(dist));
app.get(/^(?!\/api\/).*/, (req, res, next) => {
  res.sendFile(path.join(dist, 'index.html'), (err) => (err ? next() : undefined));
});

const httpServer = createServer(app);
const io = new SocketIOServer(httpServer, {
  cors: { origin: (origin, cb) => cb(null, !origin || allowed.has(origin)) },
});

// Every socket needs a signed-in user; kids also need guardian consent (locked mode, 7.4).
io.use(socketAuth());

io.on('connection', (socket) => {
  // Real signalling / presence handlers are added with group meets (Phase 8).
  socket.on('disconnect', () => {});
});

httpServer.listen(PORT, () => {
  console.log(`TruCare NGO server on http://localhost:${PORT}`);
  console.log(`  ${describeAdmin()}`);
  console.log('  GET /api/health, /api/me; POST /api/invites/check, /api/kids/{join,sign-in,me/pin}, /api/staff/{join,invites,...}');
  if (devSignIn) console.log('  DEV: /api/dev/accounts, /api/dev/sign-in (Auth emulator only)');
});

export { app, io };
