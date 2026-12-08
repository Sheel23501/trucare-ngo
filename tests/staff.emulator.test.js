// Counsellor accounts against the auth + firestore emulators (step 7.5). npm run test:server
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import express from 'express';
import { getApps, deleteApp } from 'firebase-admin/app';
import { adminDb, adminAuth } from '../server/firebaseAdmin.js';
import { staffRouter } from '../server/routes/staff.js';
import { kidsRouter } from '../server/routes/kids.js';
import { buildClaims } from '../server/claims.js';
import { STAFF_MESSAGES } from '../server/staff.js';

if (!process.env.FIREBASE_AUTH_EMULATOR_HOST) throw new Error('Run with the emulators: npm run test:server');

const EMU = `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1`;
let server, base;

before(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/staff', staffRouter({ joinPerHour: 1000 }));
  app.use('/api/kids', kidsRouter({ joinPerHour: 1000, signInPer10Min: 1000 }));
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}/api`;
});
after(async () => {
  await new Promise((r) => server.close(r));
  await Promise.all(getApps().map((a) => deleteApp(a)));
});

const wipe = async (name) => {
  const all = await adminDb().collection(name).get();
  await Promise.all(all.docs.map((d) => adminDb().recursiveDelete(d.ref)));
};

const post = async (path, body, token) => {
  const r = await fetch(base + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body || {}),
  });
  return { status: r.status, body: await r.json() };
};

// Email + password sign-in on the Auth emulator, as the browser does; returns the ID token + claims.
const passwordSignIn = async (email, password) => {
  const r = await fetch(`${EMU}/accounts:signInWithPassword?key=demo`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password, returnSecureToken: true }),
  });
  const data = await r.json();
  if (!data.idToken) return { error: data.error?.message };
  return { token: data.idToken, claims: JSON.parse(Buffer.from(data.idToken.split('.')[1], 'base64url').toString()) };
};
const customSignIn = async (uid) => {
  const custom = await adminAuth().createCustomToken(uid);
  const r = await fetch(`${EMU}/accounts:signInWithCustomToken?key=demo`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: custom, returnSecureToken: true }),
  });
  return (await r.json()).idToken;
};

const PASSWORD = 'a-long-password';
let adminToken, raviToken, otherAdminToken;

beforeEach(async () => {
  for (const c of ['kids', 'inviteCodes', 'counsellors', 'auditLog']) await wipe(c);
  const { users } = await adminAuth().listUsers(1000);
  if (users.length) await adminAuth().deleteUsers(users.map((u) => u.uid));
  await adminDb().doc('ngos/ngo-a').set({ name: 'Asha', active: true, centres: [{ id: 'c1', name: 'North' }] });
  await adminDb().doc('inviteCodes/tc-cnsl-001').set({ code: 'TC-CNSL-001', codeKey: 'tc-cnsl-001', ngoId: 'ngo-a', role: 'counsellor', centreId: null, maxUses: 5, uses: 0, active: true, expiresAt: new Date(Date.now() + 86400_000) });
  await adminDb().doc('inviteCodes/tc-kids-001').set({ code: 'TC-KIDS-001', codeKey: 'tc-kids-001', ngoId: 'ngo-a', role: 'kid', centreId: 'c1', maxUses: 50, uses: 0, active: true, expiresAt: new Date(Date.now() + 86400_000) });
  for (const [uid, claims] of [['admin1', buildClaims({ role: 'ngo_admin', ngoId: 'ngo-a' })], ['ravi', buildClaims({ role: 'counsellor', ngoId: 'ngo-a' })], ['adminX', buildClaims({ role: 'ngo_admin', ngoId: 'ngo-x' })]]) {
    await adminAuth().createUser({ uid });
    await adminAuth().setCustomUserClaims(uid, claims);
  }
  adminToken = await customSignIn('admin1');
  raviToken = await customSignIn('ravi');
  otherAdminToken = await customSignIn('adminX');
});

const join = (extra = {}) => post('/staff/join', { code: 'TC-CNSL-001', name: 'Neha Singh', email: 'neha@asha.test', password: PASSWORD, ...extra });

describe('counsellor join', () => {
  test('joins with a staff invite and starts pending: no role claim, profile approved:false', async () => {
    const r = await join();
    assert.equal(r.status, 201, JSON.stringify(r.body));
    const { claims } = await passwordSignIn('neha@asha.test', PASSWORD);
    assert.equal(claims.role, undefined);
    assert.equal(claims.pendingRole, 'counsellor');
    assert.equal(claims.ngoId, 'ngo-a');
    const profile = (await adminDb().doc(`counsellors/${claims.user_id}`).get()).data();
    assert.equal(profile.approved, false);
    assert.equal(profile.email, 'neha@asha.test');
    assert.equal((await adminDb().doc('inviteCodes/tc-cnsl-001').get()).data().uses, 1);
  });

  test('only with a staff invite: a kid code or no code is refused', async () => {
    assert.equal((await join({ code: 'TC-KIDS-001' })).body.code, 'INVITE_WRONG_ROLE');
    assert.equal((await join({ code: '' })).body.code, 'INVITE_MISSING');
    assert.equal((await adminAuth().listUsers()).users.length, 3, 'no Auth user was made');
  });

  test('details are checked; a taken email is refused without using the invite', async () => {
    assert.equal((await join({ password: 'short' })).body.error, STAFF_MESSAGES.PASSWORD_WEAK);
    assert.equal((await join({ email: 'nope' })).body.code, 'EMAIL_INVALID');
    assert.equal((await join({ name: ' ' })).body.code, 'NAME_REQUIRED');
    await join();
    const again = await join({ name: 'Someone Else' });
    assert.equal(again.status, 409);
    assert.equal(again.body.code, 'EMAIL_TAKEN');
    assert.equal((await adminDb().doc('inviteCodes/tc-cnsl-001').get()).data().uses, 1);
  });
});

describe('staff invites and approval (NGO admin)', () => {
  test('admin makes a single-use staff invite; it works once', async () => {
    const r = await post('/staff/invites', {}, adminToken);
    assert.equal(r.status, 201);
    assert.match(r.body.code, /^TC-STAFF-[A-Z2-9]{6}$/);
    assert.equal((await join({ code: r.body.code })).status, 201);
    assert.equal((await join({ code: r.body.code, email: 'two@asha.test' })).body.code, 'INVITE_USED_UP');
  });

  test('counsellors and kids cannot make invites or approve', async () => {
    assert.equal((await post('/staff/invites', {}, raviToken)).status, 403);
    assert.equal((await post('/staff/invites', {})).status, 401);
  });

  test('admin approves: role claim set, pendingRole gone, profile approved, audit entry', async () => {
    await join();
    const { claims: before } = await passwordSignIn('neha@asha.test', PASSWORD);
    const r = await post(`/staff/counsellors/${before.user_id}/approve`, {}, adminToken);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    const { claims } = await passwordSignIn('neha@asha.test', PASSWORD);
    assert.equal(claims.role, 'counsellor');
    assert.equal(claims.pendingRole, undefined);
    assert.equal((await adminDb().doc(`counsellors/${before.user_id}`).get()).data().approved, true);
    const audit = (await adminDb().collection('auditLog').where('action', '==', 'approve_counsellor').get()).docs.map((d) => d.data());
    assert.equal(audit.length, 1);
    assert.equal(audit[0].actorId, 'admin1');
    assert.equal(audit[0].targetId, before.user_id);
    assert.equal((await post(`/staff/counsellors/${before.user_id}/approve`, {}, adminToken)).body.code, 'ALREADY_APPROVED');
  });

  test("another NGO's admin can't approve, and a counsellor can't approve", async () => {
    await join();
    const { claims } = await passwordSignIn('neha@asha.test', PASSWORD);
    assert.equal((await post(`/staff/counsellors/${claims.user_id}/approve`, {}, otherAdminToken)).body.code, 'NOT_FOUND');
    assert.equal((await post(`/staff/counsellors/${claims.user_id}/approve`, {}, raviToken)).status, 403);
    assert.equal((await adminDb().doc(`counsellors/${claims.user_id}`).get()).data().approved, false);
  });
});

describe('forgot PIN: reset by a counsellor or admin', () => {
  let kidUid, username;
  beforeEach(async () => {
    const j = await post('/kids/join', { code: 'TC-KIDS-001', dob: '2011-03-04', pin: '4826' });
    username = j.body.username;
    kidUid = (await adminDb().collection('kids').where('username', '==', username).get()).docs[0].id;
  });

  test('assigned counsellor resets; temp PIN signs in once and must be changed; old PIN stops working', async () => {
    await adminDb().doc(`kids/${kidUid}`).update({ assignedCounsellorId: 'ravi' });
    const r = await post(`/staff/kids/${kidUid}/reset-pin`, {}, raviToken);
    assert.equal(r.status, 200, JSON.stringify(r.body));
    assert.equal(r.body.username, username);
    assert.match(r.body.tempPin, /^\d{6}$/);
    assert.equal((await post('/kids/sign-in', { username, pin: '4826' })).status, 401, 'old PIN no longer works');

    const s = await post('/kids/sign-in', { username, pin: r.body.tempPin });
    assert.equal(s.status, 200);
    assert.equal(s.body.mustChangePin, true);
    const kidToken = (await (await fetch(`${EMU}/accounts:signInWithCustomToken?key=demo`, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: s.body.token, returnSecureToken: true }),
    })).json()).idToken;
    assert.equal((await post('/kids/me/pin', { pin: '1111' }, kidToken)).body.code, 'PIN_TOO_EASY');
    assert.equal((await post('/kids/me/pin', { pin: '7391' }, kidToken)).status, 200);
    const after = await post('/kids/sign-in', { username, pin: '7391' });
    assert.equal(after.status, 200);
    assert.equal(after.body.mustChangePin, false);

    const audit = (await adminDb().collection('auditLog').where('action', '==', 'reset_pin').get()).docs.map((d) => d.data());
    assert.equal(audit.length, 1);
    assert.equal(audit[0].kidId, kidUid);
    assert.equal(audit[0].actorId, 'ravi');
  });

  test("a counsellor can't reset a kid who isn't assigned to them", async () => {
    const r = await post(`/staff/kids/${kidUid}/reset-pin`, {}, raviToken);
    assert.equal(r.status, 403);
    assert.equal(r.body.code, 'NOT_YOUR_KID');
  });

  test("the NGO admin can reset any kid in their NGO, not another NGO's", async () => {
    assert.equal((await post(`/staff/kids/${kidUid}/reset-pin`, {}, adminToken)).status, 200);
    assert.equal((await post(`/staff/kids/${kidUid}/reset-pin`, {}, otherAdminToken)).body.code, 'NOT_FOUND');
  });

  test('a reset clears a lockout', async () => {
    for (let i = 0; i < 5; i += 1) await post('/kids/sign-in', { username, pin: '9999' });
    assert.equal((await post('/kids/sign-in', { username, pin: '4826' })).status, 423);
    const r = await post(`/staff/kids/${kidUid}/reset-pin`, {}, adminToken);
    assert.equal((await post('/kids/sign-in', { username, pin: r.body.tempPin })).status, 200);
  });

  test('a pending counsellor can do none of this', async () => {
    await join();
    const { token } = await passwordSignIn('neha@asha.test', PASSWORD);
    assert.equal((await post(`/staff/kids/${kidUid}/reset-pin`, {}, token)).body.code, 'FORBIDDEN');
    assert.equal((await post('/staff/invites', {}, token)).body.code, 'FORBIDDEN');
  });
});
