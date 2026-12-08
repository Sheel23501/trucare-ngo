// Unit tests for the pure parts of server/kids.js (step 7.2). npm run test:unit
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ageFromDob, checkAge, checkPin, nextLockState, normaliseUsername, newUsername, KidError, MAX_TRIES, LOCK_MINUTES } from '../server/kids.js';

const NOW = new Date('2026-12-09T10:00:00Z');
const code = (fn) => { try { fn(); } catch (e) { assert.ok(e instanceof KidError, e); return e.code; } return 'OK'; };

test('age counts whole years, birthday-aware', () => {
  assert.equal(ageFromDob('2014-12-09', NOW).age, 12); // 12 today
  assert.equal(ageFromDob('2014-12-10', NOW).age, 11); // 12 tomorrow
  assert.equal(ageFromDob('2008-12-09', NOW).age, 18);
  assert.equal(ageFromDob('2008-12-08', NOW).age, 18);
  assert.equal(ageFromDob('2007-12-09', NOW).age, 19);
  assert.equal(ageFromDob('2012-02-29', NOW).age, 14);
});

test('only 12 to 18 may join; age band is set', () => {
  assert.equal(code(() => checkAge('2014-12-10', NOW)), 'TOO_YOUNG');
  assert.deepEqual(checkAge('2014-12-09', NOW), { age: 12, birthYear: 2014, ageBand: '12-14' });
  assert.equal(checkAge('2011-06-01', NOW).ageBand, '15-16');
  assert.equal(checkAge('2009-06-01', NOW).ageBand, '17-18');
  assert.equal(checkAge('2007-12-10', NOW).ageBand, '17-18'); // 18, turns 19 tomorrow
  assert.equal(code(() => checkAge('2007-12-09', NOW)), 'TOO_OLD');
});

test('bad dates are rejected', () => {
  for (const d of ['', null, '2014-13-01', '2014-02-30', '14-01-2014', '2030-01-01', '1800-01-01', 'yesterday']) {
    assert.equal(code(() => checkAge(d, NOW)), 'DOB_INVALID', String(d));
  }
});

test('PIN: 4 to 6 digits, not all the same, not in a row', () => {
  for (const p of ['4826', '93716', '205813']) assert.equal(checkPin(p), p);
  for (const p of ['', '123', '1234567', '12a4', ' 4826', 4826.5]) assert.equal(code(() => checkPin(p)), 'PIN_FORMAT', String(p));
  for (const p of ['0000', '1111', '1234', '4321', '123456', '987654', '6789']) assert.equal(code(() => checkPin(p)), 'PIN_TOO_EASY', p);
});

test(`lockout: ${MAX_TRIES} wrong tries lock for ${LOCK_MINUTES} minutes`, () => {
  const now = NOW.getTime();
  let state = { failedAttempts: 0, lockedUntil: null };
  for (let i = 1; i < MAX_TRIES; i += 1) {
    const r = nextLockState(state, { ok: false, now });
    assert.equal(r.outcome, 'wrong');
    state = r.write;
    assert.equal(state.failedAttempts, i);
  }
  const locked = nextLockState(state, { ok: false, now });
  assert.equal(locked.outcome, 'now-locked');
  assert.equal(locked.write.lockedUntil.getTime(), now + LOCK_MINUTES * 60000);
  // even the right PIN is refused while locked
  const during = nextLockState(locked.write, { ok: true, now: now + 14 * 60000 });
  assert.equal(during.outcome, 'locked');
  assert.equal(during.minutesLeft, 1);
  assert.equal(during.write, null);
  // after the lock, the right PIN works and resets the count
  const afterOk = nextLockState(locked.write, { ok: true, now: now + 15 * 60000 });
  assert.equal(afterOk.outcome, 'ok');
  assert.equal(afterOk.write.failedAttempts, 0);
  // after the lock, a wrong PIN starts a fresh count
  const afterWrong = nextLockState(locked.write, { ok: false, now: now + 16 * 60000 });
  assert.equal(afterWrong.write.failedAttempts, 1);
});

test('a right PIN resets earlier wrong tries', () => {
  const r = nextLockState({ failedAttempts: 3 }, { ok: true, now: NOW.getTime() });
  assert.equal(r.outcome, 'ok');
  assert.equal(r.write.failedAttempts, 0);
});

test('usernames', () => {
  assert.equal(normaliseUsername('  TC-48213 '), 'tc-48213');
  assert.match(newUsername(), /^tc-\d{5}$/);
});
