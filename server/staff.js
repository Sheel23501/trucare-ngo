// Counsellor accounts (step 7.5).
//   joinCounsellor      email + password account, only with a staff invite from the NGO admin;
//                       starts pending: claims { ngoId, pendingRole } and no role, so the rules
//                       give it nothing and the dashboard is empty until approved.
//   createStaffInvite   NGO admin makes a single-use counsellor invite code.
//   approveCounsellor   NGO admin approves: the role claim is written, then the profile.
//   resetKidPin         an assigned counsellor/lead or the NGO admin resets a kid's PIN to a
//                       one-time temporary PIN (no SMS); the kid must choose a new one at sign-in.
import { randomInt } from 'node:crypto';
import bcrypt from 'bcryptjs';
import { adminAuth, adminDb } from './firebaseAdmin.js';
import { buildClaims, buildPendingStaffClaims } from './claims.js';
import { checkInvite, redeemInvite, codeKeyOf } from './invites.js';
import { checkPin, BCRYPT_COST } from './kids.js';
import { writeAudit } from './audit.js';
import { COLLECTIONS, SUBCOLLECTIONS, COUNSELLOR_ROLES } from '../src/config/model.js';

export class StaffError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = 'StaffError';
    this.code = code;
    this.status = status;
  }
}

export const STAFF_MESSAGES = Object.freeze({
  NAME_REQUIRED: 'Please enter your name.',
  EMAIL_INVALID: 'Please enter a valid email address.',
  PASSWORD_WEAK: 'Use a password of at least 10 characters.',
  EMAIL_TAKEN: 'An account with this email already exists. Try signing in.',
  NOT_FOUND: 'That person isn’t in your NGO.',
  ALREADY_APPROVED: 'This counsellor is already approved.',
  NOT_YOUR_KID: 'You can only reset the PIN of a young person assigned to you.',
});
const fail = (code, status = 400) => { throw new StaffError(code, STAFF_MESSAGES[code], status); };

export const MIN_PASSWORD = 10;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const checkStaffDetails = ({ name, email, password }) => {
  const n = String(name ?? '').trim().replace(/\s+/g, ' ');
  const e = String(email ?? '').trim().toLowerCase();
  if (n.length < 2 || n.length > 80) fail('NAME_REQUIRED');
  if (!EMAIL.test(e) || e.length > 200) fail('EMAIL_INVALID');
  if (typeof password !== 'string' || password.length < MIN_PASSWORD || password.length > 200) fail('PASSWORD_WEAK');
  return { name: n, email: e, password };
};

const counsellors = () => adminDb().collection(COLLECTIONS.counsellors);

export const joinCounsellor = async ({ code, name, email, password }) => {
  const details = checkStaffDetails({ name, email, password });
  await checkInvite(code, { role: 'counsellor' }); // fail fast before making an Auth user

  let user;
  try {
    user = await adminAuth().createUser({ email: details.email, password: details.password, displayName: details.name, emailVerified: false });
  } catch (err) {
    if (err?.code === 'auth/email-already-exists') fail('EMAIL_TAKEN', 409);
    throw err;
  }
  const { uid } = user;
  try {
    const invite = await adminDb().runTransaction(async (tx) => {
      const inv = await redeemInvite(tx, code, { role: 'counsellor', by: uid });
      inv.apply();
      tx.create(counsellors().doc(uid), {
        name: details.name, email: details.email, ngoId: inv.ngoId, role: 'counsellor',
        approved: false, onDuty: false, centreIds: inv.centreId ? [inv.centreId] : [],
        joinedWith: inv.codeKey, createdAt: new Date(),
      });
      return inv;
    });
    await adminAuth().setCustomUserClaims(uid, buildPendingStaffClaims({ ngoId: invite.ngoId }));
    return { uid, ngoId: invite.ngoId };
  } catch (err) {
    await Promise.allSettled([adminAuth().deleteUser(uid), counsellors().doc(uid).delete()]);
    throw err;
  }
};

const STAFF_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I
const randomStaffCode = () => `TC-STAFF-${Array.from({ length: 6 }, () => STAFF_CODE_ALPHABET[randomInt(STAFF_CODE_ALPHABET.length)]).join('')}`;

export const createStaffInvite = async (admin, { days = 14 } = {}) => {
  for (let i = 0; i < 5; i += 1) {
    const code = randomStaffCode();
    const ref = adminDb().collection(COLLECTIONS.inviteCodes).doc(codeKeyOf(code));
    const expiresAt = new Date(Date.now() + days * 86400_000);
    try {
      await ref.create({
        code, codeKey: codeKeyOf(code), ngoId: admin.ngoId, role: 'counsellor', centreId: null,
        maxUses: 1, uses: 0, active: true, expiresAt, createdBy: admin.uid, createdAt: new Date(),
      });
      await writeAudit({ ngoId: admin.ngoId, actorId: admin.uid, actorRole: admin.role, action: 'create_staff_invite', targetType: 'inviteCode', targetId: codeKeyOf(code) });
      return { code, expiresAt };
    } catch (err) {
      if (err?.code !== 6 && !/already exists/i.test(err?.message || '')) throw err; // 6 = ALREADY_EXISTS: try another code
    }
  }
  throw new StaffError('CODE_FAILED', 'Couldn’t make a code. Please try again.', 503);
};

export const approveCounsellor = async (admin, uid) => {
  const ref = counsellors().doc(String(uid || ''));
  const snap = await ref.get();
  if (!snap.exists || snap.data().ngoId !== admin.ngoId) fail('NOT_FOUND', 404);
  const profile = snap.data();
  if (profile.approved === true) fail('ALREADY_APPROVED', 409);
  const role = COUNSELLOR_ROLES.includes(profile.role) ? profile.role : 'counsellor';
  // claim first: it is what the rules trust; the profile copy follows
  const user = await adminAuth().getUser(ref.id);
  await adminAuth().setCustomUserClaims(ref.id, buildClaims({ role, ngoId: admin.ngoId }, user.customClaims));
  await ref.update({ approved: true, approvedBy: admin.uid, approvedAt: new Date() });
  await writeAudit({ ngoId: admin.ngoId, actorId: admin.uid, actorRole: admin.role, action: 'approve_counsellor', targetType: 'counsellor', targetId: ref.id });
  return { uid: ref.id, role };
};

/** Random 6-digit temporary PIN that passes checkPin. */
export const temporaryPin = () => {
  for (;;) {
    const pin = String(randomInt(0, 1_000_000)).padStart(6, '0');
    try { return checkPin(pin); } catch { /* too easy: draw again */ }
  }
};

export const resetKidPin = async (actor, kidId) => {
  const kidRef = adminDb().collection(COLLECTIONS.kids).doc(String(kidId || ''));
  const snap = await kidRef.get();
  if (!snap.exists || snap.data().ngoId !== actor.ngoId) fail('NOT_FOUND', 404);
  const kid = snap.data();
  if (actor.role !== 'ngo_admin' && kid.assignedCounsellorId !== actor.uid) fail('NOT_YOUR_KID', 403);

  const tempPin = temporaryPin();
  const pinHash = await bcrypt.hash(tempPin, BCRYPT_COST);
  await kidRef.collection(SUBCOLLECTIONS.private).doc('pin').set({
    pinHash, mustChangePin: true, failedAttempts: 0, lockedUntil: null, pinResetAt: new Date(), pinResetBy: actor.uid,
  }, { merge: true });
  await writeAudit({ ngoId: actor.ngoId, actorId: actor.uid, actorRole: actor.role, action: 'reset_pin', targetType: 'kid', targetId: kidRef.id, kidId: kidRef.id });
  return { username: kid.username, tempPin };
};
