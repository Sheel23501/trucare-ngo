// Locked mode on the server (step 7.4): requireAuth and the Socket.IO gate refuse kids without
// guardian consent. Against the auth emulator. npm run test:server
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { createServer } from 'node:http';
import express from 'express';
import { Server } from 'socket.io';
import { io as connect } from 'socket.io-client';
import { getApps, deleteApp } from 'firebase-admin/app';
import { adminAuth } from '../server/firebaseAdmin.js';
import { requireAuth, socketAuth } from '../server/auth.js';
import { buildClaims } from '../server/claims.js';

if (!process.env.FIREBASE_AUTH_EMULATOR_HOST) throw new Error('Run with the emulators: npm run test:server');

const USERS = {
  kidOk: buildClaims({ role: 'kid', ngoId: 'ngo-a', consented: true }),
  kidLocked: buildClaims({ role: 'kid', ngoId: 'ngo-a', consented: false }),
  counsellor: buildClaims({ role: 'counsellor', ngoId: 'ngo-a' }),
  noRole: {},
};
const tokens = {};
let http, base, io;

const idTokenFor = async (uid) => {
  const custom = await adminAuth().createCustomToken(uid);
  const r = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=demo`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: custom, returnSecureToken: true }),
  });
  return (await r.json()).idToken;
};

before(async () => {
  for (const [uid, claims] of Object.entries(USERS)) {
    await adminAuth().deleteUser(uid).catch(() => {});
    await adminAuth().createUser({ uid });
    await adminAuth().setCustomUserClaims(uid, claims);
    tokens[uid] = await idTokenFor(uid);
  }
  const app = express();
  app.get('/me', requireAuth({ consent: false }), (req, res) => res.json(req.user));
  app.get('/kid-thing', requireAuth(), (req, res) => res.json({ ok: true }));
  app.get('/staff-thing', requireAuth({ roles: ['counsellor', 'safeguarding_lead'] }), (req, res) => res.json({ ok: true }));
  http = createServer(app);
  io = new Server(http);
  io.use(socketAuth());
  io.on('connection', (s) => s.emit('hello', s.data.user.uid));
  await new Promise((r) => http.listen(0, r));
  base = `http://127.0.0.1:${http.address().port}`;
});

after(async () => {
  io.close();
  await new Promise((r) => http.close(r));
  await Promise.all(getApps().map((a) => deleteApp(a)));
});

const get = async (path, token) => {
  const r = await fetch(base + path, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  return { status: r.status, body: await r.json() };
};

const socketResult = (token) => new Promise((resolve) => {
  const s = connect(base, { auth: token ? { token } : {}, transports: ['websocket'], reconnection: false, timeout: 5000 });
  s.on('hello', (uid) => { s.close(); resolve({ ok: true, uid }); });
  s.on('connect_error', (e) => { s.close(); resolve({ ok: false, code: e.data?.code, message: e.message }); });
});

describe('HTTP', () => {
  test('/me works in locked mode and reports consent', async () => {
    const r = await get('/me', tokens.kidLocked);
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, { uid: 'kidLocked', role: 'kid', ngoId: 'ngo-a', consented: false });
  });
  test('no token or a bad token is refused', async () => {
    assert.equal((await get('/me')).body.code, 'AUTH_REQUIRED');
    assert.equal((await get('/me', 'not-a-token')).body.code, 'AUTH_INVALID');
  });
  test('an unconsented kid is refused everything else', async () => {
    const r = await get('/kid-thing', tokens.kidLocked);
    assert.equal(r.status, 403);
    assert.equal(r.body.code, 'CONSENT_REQUIRED');
  });
  test('a consented kid and a counsellor are let in', async () => {
    assert.equal((await get('/kid-thing', tokens.kidOk)).status, 200);
    assert.equal((await get('/kid-thing', tokens.counsellor)).status, 200);
  });
  test('roles are enforced; no role means nothing', async () => {
    assert.equal((await get('/staff-thing', tokens.kidOk)).body.code, 'FORBIDDEN');
    assert.equal((await get('/staff-thing', tokens.counsellor)).status, 200);
    assert.equal((await get('/me', tokens.noRole)).body.code, 'FORBIDDEN');
  });
});

describe('Socket.IO (meets, Phase 8)', () => {
  test('an unconsented kid cannot connect', async () => {
    assert.deepEqual(await socketResult(tokens.kidLocked), { ok: false, code: 'CONSENT_REQUIRED', message: 'This opens once your guardian has said yes.' });
  });
  test('a consented kid and a counsellor connect', async () => {
    assert.deepEqual(await socketResult(tokens.kidOk), { ok: true, uid: 'kidOk' });
    assert.deepEqual(await socketResult(tokens.counsellor), { ok: true, uid: 'counsellor' });
  });
  test('no token is refused', async () => {
    assert.equal((await socketResult(null)).code, 'AUTH_REQUIRED');
  });
  test('a revoked session is refused', async () => {
    await new Promise((r) => setTimeout(r, 1100)); // revocation is second-granular
    await adminAuth().revokeRefreshTokens('kidOk');
    assert.equal((await socketResult(tokens.kidOk)).code, 'AUTH_INVALID');
  });
});
