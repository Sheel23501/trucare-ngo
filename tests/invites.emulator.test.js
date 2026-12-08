// Invite codes against the Firestore emulator (step 7.1): the HTTP route and redeeming in a
// transaction. Run: npm run test:server (starts the auth + firestore emulators).
import assert from 'node:assert/strict';
import { after, before, beforeEach, describe, test } from 'node:test';
import express from 'express';
import { getApps, deleteApp } from 'firebase-admin/app';
import { adminDb } from '../server/firebaseAdmin.js';
import { invitesRouter } from '../server/routes/invites.js';
import { redeemInvite, INVITE_MESSAGES } from '../server/invites.js';

if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error('Run with the emulators: npm run test:server');

const day = 86400_000;
let server, base;

before(async () => {
  const app = express();
  app.use(express.json());
  app.use('/api/invites', invitesRouter());
  await new Promise((r) => { server = app.listen(0, r); });
  base = `http://127.0.0.1:${server.address().port}/api/invites`;
});
after(async () => {
  await new Promise((r) => server.close(r));
  await Promise.all(getApps().map((a) => deleteApp(a))); // close the Firestore client so the run exits
});

beforeEach(async () => {
  const db = adminDb();
  const all = await db.collection('inviteCodes').get();
  await Promise.all(all.docs.map((d) => d.ref.delete()));
  await db.doc('ngos/ngo-a').set({ name: 'Asha', active: true, centres: [{ id: 'c-north', name: 'North Centre' }] });
  await db.doc('ngos/ngo-closed').set({ name: 'Closed', active: false, centres: [] });
  const code = (key, data) => db.doc(`inviteCodes/${key}`).set({ code: key.toUpperCase(), codeKey: key, ngoId: 'ngo-a', role: 'kid', centreId: 'c-north', maxUses: 10, uses: 0, active: true, expiresAt: new Date(Date.now() + 30 * day), ...data });
  await code('tc-good-001', {});
  await code('tc-old-001', { expiresAt: new Date(Date.now() - day) });
  await code('tc-full-001', { maxUses: 3, uses: 3 });
  await code('tc-off-001', { active: false });
  await code('tc-cnsl-001', { role: 'counsellor', centreId: null });
  await code('tc-closed-001', { ngoId: 'ngo-closed' });
  await code('tc-last-001', { maxUses: 1, uses: 0 });
});

const check = async (body) => {
  const r = await fetch(`${base}/check`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  return { status: r.status, body: await r.json() };
};

describe('POST /api/invites/check', () => {
  test('a good code returns the NGO and centre names only', async () => {
    const r = await check({ code: ' tc good 001 ' });
    assert.equal(r.status, 200);
    assert.deepEqual(r.body, { ok: true, invite: { ngoName: 'Asha', centreName: 'North Centre', role: 'kid' } });
  });

  const bad = [
    ['missing', { code: '' }, 400, 'INVITE_MISSING'],
    ['unknown', { code: 'TC-NOPE-999' }, 404, 'INVITE_NOT_FOUND'],
    ['expired', { code: 'TC-OLD-001' }, 410, 'INVITE_EXPIRED'],
    ['used up', { code: 'TC-FULL-001' }, 410, 'INVITE_USED_UP'],
    ['turned off', { code: 'TC-OFF-001' }, 410, 'INVITE_INACTIVE'],
    ['staff code on the kid join screen', { code: 'TC-CNSL-001' }, 400, 'INVITE_WRONG_ROLE'],
    ['NGO not taking members', { code: 'TC-CLOSED-001' }, 410, 'INVITE_NGO_INACTIVE'],
  ];
  for (const [label, body, status, code] of bad) {
    test(`rejects a ${label} code with a clear message`, async () => {
      const r = await check(body);
      assert.equal(r.status, status);
      assert.equal(r.body.code, code);
      assert.equal(r.body.error, INVITE_MESSAGES[code]);
    });
  }

  test('a staff code passes when checked as a counsellor invite', async () => {
    const r = await check({ code: 'TC-CNSL-001', role: 'counsellor' });
    assert.equal(r.status, 200);
    assert.equal(r.body.invite.role, 'counsellor');
  });

  test('checking does not use the code up', async () => {
    await check({ code: 'TC-GOOD-001' });
    await check({ code: 'TC-GOOD-001' });
    assert.equal((await adminDb().doc('inviteCodes/tc-good-001').get()).data().uses, 0);
  });
});

describe('redeemInvite (used by joining, 7.2 / 7.5)', () => {
  const redeem = (code, role = 'kid') => adminDb().runTransaction(async (tx) => {
    const inv = await redeemInvite(tx, code, { role, by: 'test' });
    inv.apply();
    return inv;
  });

  test('redeeming uses one up', async () => {
    const inv = await redeem('tc-good-001');
    assert.equal(inv.ngoId, 'ngo-a');
    assert.equal(inv.centreId, 'c-north');
    const after = (await adminDb().doc('inviteCodes/tc-good-001').get()).data();
    assert.equal(after.uses, 1);
    assert.equal(after.lastUsedBy, 'test');
  });

  test('bad codes are refused inside the transaction too', async () => {
    await assert.rejects(redeem('tc-old-001'), { code: 'INVITE_EXPIRED' });
    await assert.rejects(redeem('tc-full-001'), { code: 'INVITE_USED_UP' });
    assert.equal((await adminDb().doc('inviteCodes/tc-full-001').get()).data().uses, 3);
  });

  test('two joiners racing for the last use: exactly one wins', async () => {
    const results = await Promise.allSettled([redeem('tc-last-001'), redeem('tc-last-001'), redeem('tc-last-001')]);
    assert.equal(results.filter((r) => r.status === 'fulfilled').length, 1);
    for (const r of results.filter((x) => x.status === 'rejected')) assert.equal(r.reason.code, 'INVITE_USED_UP');
    assert.equal((await adminDb().doc('inviteCodes/tc-last-001').get()).data().uses, 1);
  });
});
