// Invite codes (step 7.1). A kid joins with a code from their centre; a counsellor joins with a
// staff invite from their NGO admin (7.5). Codes live in inviteCodes/{codeKey}, codeKey being the
// normalised code in lower case. Only the server reads or writes them (firestore.rules).
//
//   checkInvite(code, { role })      read-only: is the code usable? (the "Join" screen's first step)
//   redeemInvite(tx, code, { role }) inside a Firestore transaction: re-check and use one up
//                                    (called by kid join 7.2 and counsellor join 7.5)
import { adminDb } from './firebaseAdmin.js';
import { COLLECTIONS } from '../src/config/model.js';

export class InviteError extends Error {
  constructor(code, message, status = 400) {
    super(message);
    this.name = 'InviteError';
    this.code = code;
    this.status = status;
  }
}

// Messages are shown to kids as-is: short, plain, and they say what to do next.
export const INVITE_MESSAGES = Object.freeze({
  INVITE_MISSING: 'Please type the code from your centre.',
  INVITE_NOT_FOUND: 'That code doesn’t exist. Check it with your centre and try again.',
  INVITE_INACTIVE: 'That code has been turned off. Ask your centre for a new one.',
  INVITE_EXPIRED: 'That code has expired. Ask your centre for a new one.',
  INVITE_USED_UP: 'That code has been used the most times it can. Ask your centre for a new one.',
  INVITE_WRONG_ROLE: 'That code is for a different kind of account.',
  INVITE_NGO_INACTIVE: 'This centre isn’t taking new members right now.',
});

const fail = (code, status = 400) => { throw new InviteError(code, INVITE_MESSAGES[code], status); };

// "tc kids 001", " TC-KIDS-001 " → "TC-KIDS-001". Letters, digits and dashes only.
export const normaliseCode = (raw) => String(raw ?? '')
  .toUpperCase()
  .replace(/[\s_]+/g, '-')
  .replace(/[^A-Z0-9-]/g, '')
  .replace(/-+/g, '-')
  .replace(/^-|-$/g, '')
  .slice(0, 40);

export const codeKeyOf = (raw) => normaliseCode(raw).toLowerCase();

const millis = (v) => (v?.toMillis ? v.toMillis() : v instanceof Date ? v.getTime() : typeof v === 'number' ? v : null);

/**
 * Pure check of an invite document. Throws InviteError, or returns what the joiner may see.
 * `role`: the account being made ('kid', or 'counsellor' for staff invites); omit to accept any.
 */
export const evaluateInvite = (invite, { role, now = Date.now(), ngo } = {}) => {
  if (!invite) fail('INVITE_NOT_FOUND', 404);
  if (invite.active !== true) fail('INVITE_INACTIVE', 410);
  const exp = millis(invite.expiresAt);
  if (exp !== null && exp <= now) fail('INVITE_EXPIRED', 410);
  const uses = Number(invite.uses) || 0;
  const maxUses = Number(invite.maxUses) || 0;
  if (uses >= maxUses) fail('INVITE_USED_UP', 410);
  if (role && invite.role !== role) fail('INVITE_WRONG_ROLE', 400);
  if (ngo && ngo.active === false) fail('INVITE_NGO_INACTIVE', 410);
  return { usesLeft: maxUses - uses };
};

const inviteRef = (key) => adminDb().collection(COLLECTIONS.inviteCodes).doc(key);
const ngoRef = (ngoId) => adminDb().collection(COLLECTIONS.ngos).doc(ngoId);

// What the join screen may show: NGO and centre names, never counts of other members.
const describe = (invite, ngo) => ({
  code: invite.code,
  role: invite.role,
  ngoId: invite.ngoId,
  ngoName: ngo?.name || null,
  centreId: invite.centreId || null,
  centreName: ngo?.centres?.find((c) => c.id === invite.centreId)?.name || null,
});

export const checkInvite = async (rawCode, { role } = {}) => {
  const key = codeKeyOf(rawCode);
  if (!key) fail('INVITE_MISSING');
  const snap = await inviteRef(key).get();
  const invite = snap.exists ? snap.data() : null;
  const ngoSnap = invite?.ngoId ? await ngoRef(invite.ngoId).get() : null;
  const ngo = ngoSnap?.exists ? ngoSnap.data() : null;
  evaluateInvite(invite, { role, ngo });
  return describe(invite, ngo);
};

/**
 * Use one up, inside the caller's transaction (reads first: call this before any tx writes).
 * Returns the invite description. Two joiners racing for the last use: one wins, one gets
 * INVITE_USED_UP, because the transaction re-reads `uses`.
 */
export const redeemInvite = async (tx, rawCode, { role, by } = {}) => {
  const key = codeKeyOf(rawCode);
  if (!key) fail('INVITE_MISSING');
  const ref = inviteRef(key);
  const snap = await tx.get(ref);
  const invite = snap.exists ? snap.data() : null;
  const ngoSnap = invite?.ngoId ? await tx.get(ngoRef(invite.ngoId)) : null;
  const ngo = ngoSnap?.exists ? ngoSnap.data() : null;
  evaluateInvite(invite, { role, ngo });
  // returns a write to apply after all reads
  const apply = () => tx.update(ref, { uses: (Number(invite.uses) || 0) + 1, lastUsedAt: new Date(), ...(by ? { lastUsedBy: by } : {}) });
  return { ...describe(invite, ngo), codeKey: key, apply };
};
