// Unit tests for server/claims.js (step 6.4). No emulator needed: npm run test:unit
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { buildClaims, buildPendingStaffClaims, ClaimsError } from '../server/claims.js';

test('kid claims carry role, ngoId and consented (default false)', () => {
  assert.deepEqual(buildClaims({ role: 'kid', ngoId: 'ngo-asha' }), { role: 'kid', ngoId: 'ngo-asha', consented: false });
  assert.deepEqual(buildClaims({ role: 'kid', ngoId: 'ngo-asha', consented: true }), { role: 'kid', ngoId: 'ngo-asha', consented: true });
});

test('consented is strictly true, never truthy', () => {
  assert.equal(buildClaims({ role: 'kid', ngoId: 'ngo-asha', consented: 'yes' }).consented, false);
});

test('staff claims have no consented flag', () => {
  for (const role of ['counsellor', 'safeguarding_lead', 'ngo_admin']) {
    assert.deepEqual(buildClaims({ role, ngoId: 'ngo-asha', consented: true }), { role, ngoId: 'ngo-asha' });
  }
});

test('old role/ngo/consent are replaced; unrelated claims kept', () => {
  const claims = buildClaims({ role: 'counsellor', ngoId: 'ngo-b' }, { role: 'kid', ngoId: 'ngo-a', consented: true, other: 1 });
  assert.deepEqual(claims, { other: 1, role: 'counsellor', ngoId: 'ngo-b' });
});

test('rejects unknown roles, Institutions roles and bad NGO ids', () => {
  for (const role of ['admin', 'doctor', 'patient', '', undefined]) {
    assert.throws(() => buildClaims({ role, ngoId: 'ngo-asha' }), ClaimsError);
  }
  for (const ngoId of [undefined, '', 'NGO Asha', 'a', '../x', 42]) {
    assert.throws(() => buildClaims({ role: 'kid', ngoId }), ClaimsError);
  }
});

test('pending staff claims carry no role; approval removes pendingRole', () => {
  const pending = buildPendingStaffClaims({ ngoId: 'ngo-asha' });
  assert.deepEqual(pending, { ngoId: 'ngo-asha', pendingRole: 'counsellor' });
  assert.equal('role' in pending, false);
  assert.deepEqual(buildClaims({ role: 'counsellor', ngoId: 'ngo-asha' }, pending), { role: 'counsellor', ngoId: 'ngo-asha' });
  assert.throws(() => buildPendingStaffClaims({ ngoId: 'ngo-asha', pendingRole: 'ngo_admin' }), ClaimsError);
  assert.throws(() => buildPendingStaffClaims({ ngoId: 'bad id' }), ClaimsError);
});
