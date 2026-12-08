// TruCare NGO custom claims (step 6.4). Pure: no Firebase imports, so the seed, the server and the
// unit tests share one definition of what a valid claim set is.
//
// Claims (set server-side only, read by firestore.rules and the server):
//   role        'kid' | 'counsellor' | 'safeguarding_lead' | 'ngo_admin'
//   ngoId       the NGO the user belongs to (every role has one)
//   consented   kids only: true once a guardian has consented. Until then rules give a kid nothing.
//
// Staff get a counsellor/safeguarding_lead claim only once approved, so the claim itself means
// "approved". Before that (step 7.5) they carry { ngoId, pendingRole } and no role, which the
// rules treat as nobody. Kid fields that change (age band, assignment) are read from kids/{uid}, not claims.
import { ROLES } from '../src/config/model.js';

export class ClaimsError extends Error {
  constructor(message, code = 'CLAIMS_INVALID') {
    super(message);
    this.name = 'ClaimsError';
    this.code = code;
    this.status = 400;
  }
}

const NGO_ID = /^[a-z0-9][a-z0-9-]{1,62}$/;

/**
 * Build the claim set for a user. Throws ClaimsError on anything invalid.
 * `existing` keeps unrelated claims (e.g. from other tooling) but never an old role/ngoId/consented.
 */
export const buildClaims = ({ role, ngoId, consented = false }, existing = {}) => {
  if (!ROLES.includes(role)) throw new ClaimsError(`unknown role "${role}"`, 'ROLE_INVALID');
  if (typeof ngoId !== 'string' || !NGO_ID.test(ngoId)) throw new ClaimsError(`invalid ngoId "${ngoId}"`, 'NGO_INVALID');
  // eslint-disable-next-line no-unused-vars
  const { role: _r, ngoId: _n, consented: _c, pendingRole: _p, ...rest } = existing || {};
  const claims = { ...rest, role, ngoId };
  if (role === 'kid') claims.consented = consented === true;
  return claims;
};

export const PENDING_STAFF_ROLES = Object.freeze(['counsellor', 'safeguarding_lead']);

/** Claims for a counsellor who has joined but isn't approved yet (step 7.5): no role at all. */
export const buildPendingStaffClaims = ({ ngoId, pendingRole = 'counsellor' }, existing = {}) => {
  if (!PENDING_STAFF_ROLES.includes(pendingRole)) throw new ClaimsError(`unknown staff role "${pendingRole}"`, 'ROLE_INVALID');
  if (typeof ngoId !== 'string' || !NGO_ID.test(ngoId)) throw new ClaimsError(`invalid ngoId "${ngoId}"`, 'NGO_INVALID');
  // eslint-disable-next-line no-unused-vars
  const { role: _r, ngoId: _n, consented: _c, pendingRole: _p, ...rest } = existing || {};
  return { ...rest, ngoId, pendingRole };
};
