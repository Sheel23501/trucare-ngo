// Kid accounts and PIN sign-in (step 7.2). No email, no phone, no name: a kid gets a generated
// username (tc-48213) and chooses a PIN. Only the server sees the PIN hash
// (kids/{uid}/private/pin), and sign-in hands back a Firebase custom token.
//
//   joinKid({ code, dob, pin })      → { uid, username, token }
//   signInKid({ username, pin })     → { uid, username, token }
//
// Age: 12–18 from the date of birth. Only birthYear + ageBand are stored, never the full DOB.
// Lockout: 5 wrong PINs → locked for 15 minutes (per account, on top of the route's IP limit).
import { randomInt } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { FieldValue } from 'firebase-admin/firestore';
import { adminAuth, adminDb } from './firebaseAdmin.js';
import { buildClaims } from './claims.js';
import { redeemInvite } from './invites.js';
import { COLLECTIONS, SUBCOLLECTIONS, ageBandFor } from '../src/config/model.js';

export const MIN_AGE = 12;
export const MAX_AGE = 18;
export const MAX_TRIES = 5;
export const LOCK_MINUTES = 15;
export const BCRYPT_COST = 10;

export class KidError extends Error {
  constructor(code, message, status = 400, extra = {}) {
    super(message);
    this.name = 'KidError';
    this.code = code;
    this.status = status;
    this.extra = extra;
  }
}

export const KID_MESSAGES = Object.freeze({
  DOB_INVALID: 'Please enter your date of birth.',
  TOO_YOUNG: `TruCare is for ages ${MIN_AGE} to ${MAX_AGE}. Please talk to your centre about other support.`,
  TOO_OLD: `TruCare is for ages ${MIN_AGE} to ${MAX_AGE}. Please talk to your centre about other support.`,
  PIN_FORMAT: 'Your PIN must be 4 to 6 numbers.',
  PIN_TOO_EASY: 'That PIN is too easy to guess. Try numbers that aren’t all the same or in a row.',
  SIGN_IN_FAILED: 'Username or PIN is wrong.',
  LOCKED: `Too many wrong tries. Your account is paused for ${LOCK_MINUTES} minutes.`,
  ACCOUNT_DISABLED: 'This account is turned off. Please talk to your centre.',
});

const fail = (code, status = 400, extra) => { throw new KidError(code, KID_MESSAGES[code], status, extra); };

// ---- pure checks (unit-tested) ----

/** Age in whole years on `now` from 'YYYY-MM-DD'. Throws on a bad or future date. */
export const ageFromDob = (dob, now = new Date()) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(dob || ''));
  if (!m) fail('DOB_INVALID');
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  const date = new Date(Date.UTC(y, mo - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== mo - 1 || date.getUTCDate() !== d) fail('DOB_INVALID');
  if (date.getTime() > now.getTime() || y < 1900) fail('DOB_INVALID');
  let age = now.getUTCFullYear() - y;
  if (now.getUTCMonth() < mo - 1 || (now.getUTCMonth() === mo - 1 && now.getUTCDate() < d)) age -= 1;
  return { age, birthYear: y };
};

export const checkAge = (dob, now = new Date()) => {
  const { age, birthYear } = ageFromDob(dob, now);
  if (age < MIN_AGE) fail('TOO_YOUNG');
  if (age > MAX_AGE) fail('TOO_OLD');
  return { age, birthYear, ageBand: ageBandFor(age) };
};

export const checkPin = (pin) => {
  const p = String(pin ?? '');
  if (!/^\d{4,6}$/.test(p)) fail('PIN_FORMAT');
  const digits = [...p].map(Number);
  const allSame = digits.every((x) => x === digits[0]);
  const steps = digits.slice(1).map((x, i) => x - digits[i]);
  const inARow = steps.every((s) => s === 1) || steps.every((s) => s === -1);
  if (allSame || inARow) fail('PIN_TOO_EASY');
  return p;
};

export const normaliseUsername = (raw) => String(raw ?? '').trim().toLowerCase().replace(/\s+/g, '').slice(0, 20);
export const newUsername = () => `tc-${randomInt(10000, 100000)}`;

/** Lockout state after a try. Pure: returns the fields to write and the outcome. */
export const nextLockState = ({ failedAttempts = 0, lockedUntil = null } = {}, { ok, now = Date.now() }) => {
  const lockedMs = lockedUntil?.toMillis ? lockedUntil.toMillis() : lockedUntil instanceof Date ? lockedUntil.getTime() : lockedUntil;
  if (lockedMs && lockedMs > now) return { outcome: 'locked', minutesLeft: Math.ceil((lockedMs - now) / 60000), write: null };
  if (ok) return { outcome: 'ok', write: { failedAttempts: 0, lockedUntil: null, lastSignInAt: new Date(now) } };
  const tries = (lockedMs ? 0 : failedAttempts) + 1; // an expired lock starts a fresh count
  if (tries >= MAX_TRIES) return { outcome: 'now-locked', minutesLeft: LOCK_MINUTES, write: { failedAttempts: 0, lockedUntil: new Date(now + LOCK_MINUTES * 60000) } };
  return { outcome: 'wrong', triesLeft: MAX_TRIES - tries, write: { failedAttempts: tries, lockedUntil: null } };
};

// ---- Firestore + Auth ----

const kids = () => adminDb().collection(COLLECTIONS.kids);
const pinRef = (uid) => kids().doc(uid).collection(SUBCOLLECTIONS.private).doc('pin');

// A real hash to compare against when the username doesn't exist, so timing doesn't reveal it.
let dummyHash;
const getDummyHash = async () => (dummyHash ||= await bcrypt.hash('not-a-real-pin', BCRYPT_COST));

export const joinKid = async ({ code, dob, pin }) => {
  const { birthYear, ageBand } = checkAge(dob);
  const goodPin = checkPin(pin);
  const pinHash = await bcrypt.hash(goodPin, BCRYPT_COST);
  const uid = kids().doc().id;

  // One transaction: re-check + use the invite, pick a free username, create the kid docs.
  const { username, ngoId, centreId, codeKey } = await adminDb().runTransaction(async (tx) => {
    const invite = await redeemInvite(tx, code, { role: 'kid', by: uid });
    let name = null;
    for (let i = 0; i < 8 && !name; i += 1) {
      const candidate = newUsername();
      const taken = await tx.get(kids().where('username', '==', candidate).limit(1));
      if (taken.empty) name = candidate;
    }
    if (!name) throw new KidError('USERNAME_FAILED', 'Couldn’t make a username. Please try again.', 503);
    invite.apply();
    tx.create(kids().doc(uid), {
      username: name, ngoId: invite.ngoId, centreId: invite.centreId,
      ageBand, birthYear,
      consented: false, assignedCounsellorId: null,
      status: 'locked', // until a guardian consents (7.3)
      joinedWith: invite.codeKey,
      joinedAt: new Date(),
    });
    tx.create(pinRef(uid), { pinHash, failedAttempts: 0, lockedUntil: null, pinSetAt: new Date() });
    return { username: name, ngoId: invite.ngoId, centreId: invite.centreId, codeKey: invite.codeKey };
  });

  // Auth user + claims. If this fails, undo the Firestore docs so the kid can simply try again.
  try {
    await adminAuth().createUser({ uid, displayName: username });
    await adminAuth().setCustomUserClaims(uid, buildClaims({ role: 'kid', ngoId, consented: false }));
  } catch (err) {
    await Promise.allSettled([
      pinRef(uid).delete(), kids().doc(uid).delete(), adminAuth().deleteUser(uid),
      adminDb().collection(COLLECTIONS.inviteCodes).doc(codeKey).update({ uses: FieldValue.increment(-1) }), // give the use back
    ]);
    throw err;
  }
  const token = await adminAuth().createCustomToken(uid);
  return { uid, username, centreId, token };
};

export const signInKid = async ({ username, pin }) => {
  const name = normaliseUsername(username);
  const p = String(pin ?? '');
  const found = name && /^\d{4,6}$/.test(p) ? await kids().where('username', '==', name).limit(1).get() : null;
  if (!found || found.empty) {
    await bcrypt.compare(p, await getDummyHash());
    fail('SIGN_IN_FAILED', 401);
  }
  const uid = found.docs[0].id;

  const result = await adminDb().runTransaction(async (tx) => {
    const snap = await tx.get(pinRef(uid));
    const data = snap.exists ? snap.data() : {};
    const ok = data.pinHash ? await bcrypt.compare(p, data.pinHash) : false;
    const state = nextLockState(data, { ok });
    if (state.write) tx.set(pinRef(uid), state.write, { merge: true });
    return { ...state, mustChangePin: data.mustChangePin === true };
  });

  if (result.outcome === 'locked' || result.outcome === 'now-locked') fail('LOCKED', 423, { minutesLeft: result.minutesLeft });
  // same answer as an unknown username (no tries-left count), so usernames can't be probed
  if (result.outcome === 'wrong') fail('SIGN_IN_FAILED', 401);

  const user = await adminAuth().getUser(uid).catch(() => null);
  if (!user || user.disabled) fail('ACCOUNT_DISABLED', 403);
  return { uid, username: name, mustChangePin: result.mustChangePin === true, token: await adminAuth().createCustomToken(uid) };
};

/** A kid replaces a temporary PIN (after a staff reset, 7.5) or changes theirs. */
export const changeKidPin = async (uid, pin) => {
  const goodPin = checkPin(pin);
  const pinHash = await bcrypt.hash(goodPin, BCRYPT_COST);
  await pinRef(uid).set({ pinHash, mustChangePin: false, failedAttempts: 0, lockedUntil: null, pinSetAt: new Date() }, { merge: true });
};
