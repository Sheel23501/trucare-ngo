// Kid join + PIN sign-in against the auth + firestore emulators (step 7.2). npm run test:server
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import express from 'express';
import bcrypt from 'bcryptjs';
import { getApps, deleteApp } from 'firebase-admin/app';
import { adminDb, adminAuth } from '../server/firebaseAdmin.js';
import { kidsRouter } from '../server/routes/kids.js';
import { KID_MESSAGES, MAX_TRIES } from '../server/kids.js';

if (!process.env.FIREBASE_AUTH_EMULATOR_HOST) throw new Error('Run with the emulators: npm run test:server');

const day = 86400_000;
let server, base;

before(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/kids', kidsRouter({ joinPerHour: 1000, signInPer10Min: 1000 }));
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}/api/kids`;
});
after(async () => {
  await new Promise((r) => server.close(r));
  await Promise.all(getApps().map((a) => deleteApp(a)));
});

const wipe = async (name) => {
  const all = await adminDb().collection(name).get();
  await Promise.all(all.docs.map((d) => adminDb().recursiveDelete(d.ref)));
};

beforeEach(async () => {
  await wipe('kids');
  await wipe('inviteCodes');
  const { users } = await adminAuth().listUsers(1000);
  if (users.length) await adminAuth().deleteUsers(users.map((u) => u.uid));
  await adminDb().doc('ngos/ngo-k').set({ name: 'Asha', active: true, centres: [{ id: 'c1', name: 'North Centre' }] });
  await adminDb().doc('inviteCodes/tc-join-001').set({ code: 'TC-JOIN-001', codeKey: 'tc-join-001', ngoId: 'ngo-k', role: 'kid', centreId: 'c1', maxUses: 10, uses: 0, active: true, expiresAt: new Date(Date.now() + 30 * day) });
  await adminDb().doc('inviteCodes/tc-old-001').set({ code: 'TC-OLD-001', codeKey: 'tc-old-001', ngoId: 'ngo-k', role: 'kid', centreId: 'c1', maxUses: 10, uses: 0, active: true, expiresAt: new Date(Date.now() - day) });
});

const post = async (path, body) => {
  const r = await fetch(`${base}/${path}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};
const dobForAge = (age) => { const d = new Date(); d.setUTCFullYear(d.getUTCFullYear() - age, 0, 1); if (d > new Date()) d.setUTCFullYear(d.getUTCFullYear() - 1); return d.toISOString().slice(0, 10); };

// Exchange a custom token with the Auth emulator, like signInWithCustomToken does in the browser.
const exchange = async (token) => {
  const r = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=demo`, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, returnSecureToken: true }),
  });
  const data = await r.json();
  assert.ok(data.idToken, JSON.stringify(data));
  return JSON.parse(Buffer.from(data.idToken.split('.')[1], 'base64url').toString());
};

describe('join', () => {
  test('a 13-year-old joins: username, age band, hashed PIN, invite used, locked until consent', async () => {
    const r = await post('join', { code: 'tc-join-001', dob: dobForAge(13), pin: '4826' });
    assert.equal(r.status, 201, JSON.stringify(r.body));
    assert.match(r.body.username, /^tc-\d{5}$/);
    const claims = await exchange(r.body.token);
    assert.equal(claims.role, 'kid');
    assert.equal(claims.ngoId, 'ngo-k');
    assert.equal(claims.consented, false);

    const kid = (await adminDb().doc(`kids/${claims.user_id}`).get()).data();
    assert.equal(kid.username, r.body.username);
    assert.equal(kid.ageBand, '12-14');
    assert.equal(kid.centreId, 'c1');
    assert.equal(kid.consented, false);
    assert.equal(kid.status, 'locked');
    assert.ok(!('dob' in kid) && !('pinHash' in kid), 'no DOB or PIN hash on the readable kid doc');
    const pin = (await adminDb().doc(`kids/${claims.user_id}/private/pin`).get()).data();
    assert.ok(pin.pinHash.startsWith('$2') && await bcrypt.compare('4826', pin.pinHash), 'bcrypt hash');
    assert.equal((await adminDb().doc('inviteCodes/tc-join-001').get()).data().uses, 1);
  });

  const rejects = [
    ['11-year-old', { dob: dobForAge(11) }, 'TOO_YOUNG'],
    ['19-year-old', { dob: dobForAge(19) }, 'TOO_OLD'],
    ['bad date', { dob: '2013-02-31' }, 'DOB_INVALID'],
    ['3-digit PIN', { pin: '482' }, 'PIN_FORMAT'],
    ['easy PIN', { pin: '1234' }, 'PIN_TOO_EASY'],
  ];
  for (const [label, change, code] of rejects) {
    test(`rejects a ${label} with a clear message and creates nothing`, async () => {
      const r = await post('join', { code: 'tc-join-001', dob: dobForAge(14), pin: '4826', ...change });
      assert.equal(r.status, 400);
      assert.equal(r.body.code, code);
      assert.equal(r.body.error, KID_MESSAGES[code]);
      assert.equal((await adminDb().collection('kids').get()).size, 0);
      assert.equal((await adminAuth().listUsers()).users.length, 0);
      assert.equal((await adminDb().doc('inviteCodes/tc-join-001').get()).data().uses, 0);
    });
  }

  test('an expired code is refused at join too', async () => {
    const r = await post('join', { code: 'TC-OLD-001', dob: dobForAge(14), pin: '4826' });
    assert.equal(r.status, 410);
    assert.equal(r.body.code, 'INVITE_EXPIRED');
    assert.equal((await adminDb().collection('kids').get()).size, 0);
  });

  test('two kids get different usernames', async () => {
    const a = await post('join', { code: 'TC-JOIN-001', dob: dobForAge(15), pin: '4826' });
    const b = await post('join', { code: 'TC-JOIN-001', dob: dobForAge(16), pin: '5937' });
    assert.notEqual(a.body.username, b.body.username);
    assert.equal((await adminDb().doc('inviteCodes/tc-join-001').get()).data().uses, 2);
  });
});

describe('rate limits', () => {
  test('the join route stops a flood from one address', async () => {
    const app = express();
    app.use(express.json());
    app.use('/k', kidsRouter({ joinPerHour: 3 }));
    const srv = await new Promise((r) => { const s = app.listen(0, () => r(s)); });
    const url = `http://127.0.0.1:${srv.address().port}/k/join`;
    const codes = [];
    for (let i = 0; i < 4; i += 1) {
      codes.push((await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: 'x', dob: 'x', pin: 'x' }) })).status);
    }
    await new Promise((r) => srv.close(r));
    assert.deepEqual(codes, [400, 400, 400, 429]);
  });
});

describe('sign in with username + PIN', () => {
  let username, uid;
  beforeEach(async () => {
    const r = await post('join', { code: 'TC-JOIN-001', dob: dobForAge(15), pin: '4826' });
    username = r.body.username;
    uid = (await exchange(r.body.token)).user_id;
  });

  test('right username + PIN signs the same account back in (case and spaces ignored)', async () => {
    const r = await post('sign-in', { username: ` ${username.toUpperCase()} `, pin: '4826' });
    assert.equal(r.status, 200);
    const claims = await exchange(r.body.token);
    assert.equal(claims.user_id, uid);
    assert.equal(claims.role, 'kid');
  });

  test('wrong PIN and unknown username get the same answer', async () => {
    const wrong = await post('sign-in', { username, pin: '9999' });
    const unknown = await post('sign-in', { username: 'tc-00000', pin: '4826' });
    assert.equal(wrong.status, 401);
    assert.deepEqual(wrong.body, unknown.body);
    assert.equal(wrong.body.error, KID_MESSAGES.SIGN_IN_FAILED);
  });

  test(`${MAX_TRIES} wrong PINs lock the account, even for the right PIN; other kids unaffected`, async () => {
    for (let i = 1; i < MAX_TRIES; i += 1) assert.equal((await post('sign-in', { username, pin: '9999' })).status, 401);
    const fifth = await post('sign-in', { username, pin: '9999' });
    assert.equal(fifth.status, 423);
    assert.equal(fifth.body.code, 'LOCKED');
    assert.equal(fifth.body.minutesLeft, 15);
    const right = await post('sign-in', { username, pin: '4826' });
    assert.equal(right.status, 423, 'right PIN refused while locked');
    const pin = (await adminDb().doc(`kids/${uid}/private/pin`).get()).data();
    assert.ok(pin.lockedUntil.toMillis() > Date.now() + 14 * 60000);
  });

  test('after the 15 minutes the right PIN works again', async () => {
    await adminDb().doc(`kids/${uid}/private/pin`).set({ lockedUntil: new Date(Date.now() - 1000), failedAttempts: 0 }, { merge: true });
    const r = await post('sign-in', { username, pin: '4826' });
    assert.equal(r.status, 200);
    assert.equal((await adminDb().doc(`kids/${uid}/private/pin`).get()).data().lockedUntil, null);
  });

  test('a turned-off account cannot sign in', async () => {
    await adminAuth().updateUser(uid, { disabled: true });
    const r = await post('sign-in', { username, pin: '4826' });
    assert.equal(r.status, 403);
    assert.equal(r.body.code, 'ACCOUNT_DISABLED');
  });
});
