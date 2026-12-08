// Unit tests for the pure parts of server/invites.js (step 7.1). npm run test:unit
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { normaliseCode, codeKeyOf, evaluateInvite, InviteError, INVITE_MESSAGES } from '../server/invites.js';

const NOW = Date.parse('2026-12-09T10:00:00Z');
const good = { code: 'TC-KIDS-001', role: 'kid', active: true, uses: 2, maxUses: 50, expiresAt: new Date(NOW + 86400_000) };
const code = (fn) => { try { fn(); } catch (e) { assert.ok(e instanceof InviteError); return e.code; } return 'OK'; };

test('codes are normalised the way kids type them', () => {
  assert.equal(normaliseCode(' tc-kids-001 '), 'TC-KIDS-001');
  assert.equal(normaliseCode('tc kids 001'), 'TC-KIDS-001');
  assert.equal(normaliseCode('TC__KIDS--001'), 'TC-KIDS-001');
  assert.equal(normaliseCode('tc-kids-001!'), 'TC-KIDS-001');
  assert.equal(codeKeyOf('TC-KIDS-001'), 'tc-kids-001');
  assert.equal(codeKeyOf('../../ngos/x'), 'ngosx'); // no slashes: can't escape the collection
  assert.equal(codeKeyOf(''), '');
  assert.equal(codeKeyOf(undefined), '');
});

test('a good code passes and reports uses left', () => {
  assert.deepEqual(evaluateInvite(good, { role: 'kid', now: NOW }), { usesLeft: 48 });
});

test('each bad code gets its own reason', () => {
  assert.equal(code(() => evaluateInvite(null, { now: NOW })), 'INVITE_NOT_FOUND');
  assert.equal(code(() => evaluateInvite({ ...good, active: false }, { now: NOW })), 'INVITE_INACTIVE');
  assert.equal(code(() => evaluateInvite({ ...good, expiresAt: new Date(NOW - 1) }, { now: NOW })), 'INVITE_EXPIRED');
  assert.equal(code(() => evaluateInvite({ ...good, expiresAt: new Date(NOW) }, { now: NOW })), 'INVITE_EXPIRED');
  assert.equal(code(() => evaluateInvite({ ...good, uses: 50 }, { now: NOW })), 'INVITE_USED_UP');
  assert.equal(code(() => evaluateInvite({ ...good, maxUses: undefined }, { now: NOW })), 'INVITE_USED_UP');
  assert.equal(code(() => evaluateInvite(good, { role: 'counsellor', now: NOW })), 'INVITE_WRONG_ROLE');
  assert.equal(code(() => evaluateInvite(good, { role: 'kid', now: NOW, ngo: { active: false } })), 'INVITE_NGO_INACTIVE');
});

test('no expiry date means it does not expire', () => {
  assert.equal(code(() => evaluateInvite({ ...good, expiresAt: null }, { now: NOW })), 'OK');
});

test('every error code has a plain message', () => {
  for (const [k, v] of Object.entries(INVITE_MESSAGES)) assert.ok(v.length > 10 && !/undefined/.test(v), k);
});
