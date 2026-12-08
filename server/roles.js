// Server-side role and consent claims (step 6.4). Only the server (Admin SDK) writes claims; the
// client can never set its own role, NGO or consent. Rules trust only these claims.
import { adminAuth, adminDb, adminApisAvailable } from './firebaseAdmin.js';
import { buildClaims, ClaimsError } from './claims.js';
import { COLLECTIONS } from '../src/config/model.js';

const assertAdmin = () => {
  if (!adminApisAvailable()) throw new ClaimsError('Firebase Admin is not configured on the server', 'ADMIN_UNAVAILABLE');
};

/** Set role + ngoId (+ consented for kids) on a user, keeping unrelated claims. */
export const setNgoClaims = async (uid, { role, ngoId, consented = false }) => {
  assertAdmin();
  const user = await adminAuth().getUser(uid);
  const claims = buildClaims({ role, ngoId, consented }, user.customClaims);
  await adminAuth().setCustomUserClaims(uid, claims);
  return claims;
};

/**
 * Mark a kid as consented (or not). Writes the claim first (the source of truth for rules), then
 * the copy on kids/{uid}. The kid must refresh their ID token to pick up the new claim.
 */
export const setConsented = async (uid, consented) => {
  assertAdmin();
  const user = await adminAuth().getUser(uid);
  const current = user.customClaims || {};
  if (current.role !== 'kid') throw new ClaimsError('only kids have a consent claim', 'NOT_A_KID');
  const claims = buildClaims({ role: 'kid', ngoId: current.ngoId, consented }, current);
  await adminAuth().setCustomUserClaims(uid, claims);
  await adminDb().collection(COLLECTIONS.kids).doc(uid).set(
    { consented: consented === true, status: consented === true ? 'active' : 'locked' },
    { merge: true },
  );
  return claims;
};
