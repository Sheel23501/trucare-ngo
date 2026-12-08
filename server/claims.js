// TruCare NGO custom claims (step 6.4). Pure: no Firebase imports, so the seed, the server and the
// unit tests share one definition of what a valid claim set is.
//
// Claims (set server-side only, read by firestore.rules and the server):
//   role        'kid' | 'counsellor' | 'safeguarding_lead' | 'ngo_admin'
//   ngoId       the NGO the user belongs to (every role has one)
//   consented   kids only: true once a guardian has consented. Until then rules give a kid nothing.
//
// Staff get a counsellor/safeguarding_lead claim only once approved, so the claim itself means
// "approved". Kid fields that change (age band, assignment) are read from kids/{uid}, not claims.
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
  const { role: _r, ngoId: _n, consented: _c, ...rest } = existing || {};
  const claims = { ...rest, role, ngoId };
  if (role === 'kid') claims.consented = consented === true;
  return claims;
};
