// Request and socket authentication (step 7.4). Clients send a Firebase ID token
// (`Authorization: Bearer <idToken>`, or socket `auth.token`). Only the token's server-set claims
// are trusted: role, ngoId and, for kids, consented.
import { adminAuth, adminApisAvailable } from './firebaseAdmin.js';

export class AuthError extends Error {
  constructor(code, message, status) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

const MESSAGES = {
  AUTH_REQUIRED: 'Please sign in.',
  AUTH_INVALID: 'Your sign-in has expired. Please sign in again.',
  FORBIDDEN: 'You can’t do that.',
  CONSENT_REQUIRED: 'This opens once your guardian has said yes.',
  SERVICE_UNAVAILABLE: 'Sign-in is not available right now.',
};
const fail = (code, status) => { throw new AuthError(code, MESSAGES[code], status); };

/** Verify an ID token (also checks it wasn't revoked, e.g. by account deletion). */
export const userFromToken = async (token) => {
  if (!adminApisAvailable()) fail('SERVICE_UNAVAILABLE', 503);
  if (!token) fail('AUTH_REQUIRED', 401);
  let decoded;
  try {
    decoded = await adminAuth().verifyIdToken(token, true);
  } catch {
    fail('AUTH_INVALID', 401);
  }
  return {
    uid: decoded.uid,
    role: decoded.role || null,
    ngoId: decoded.ngoId || null,
    consented: decoded.consented === true,
  };
};

/** Locked mode (7.4): a kid without guardian consent may use nothing but sign-in and helplines. */
export const assertAllowed = (user, { roles, consent = true } = {}) => {
  if (!user.role || !user.ngoId) fail('FORBIDDEN', 403);
  if (roles && !roles.includes(user.role)) fail('FORBIDDEN', 403);
  if (consent && user.role === 'kid' && !user.consented) fail('CONSENT_REQUIRED', 403);
};

const bearer = (req) => {
  const h = req.get('authorization') || '';
  return h.startsWith('Bearer ') ? h.slice(7).trim() : null;
};

const sendError = (res, err) => {
  if (err instanceof AuthError) return res.status(err.status).json({ error: err.message, code: err.code });
  console.error('[auth] failed:', err?.message || err);
  return res.status(500).json({ error: 'Something went wrong. Please try again.', code: 'SERVER_ERROR' });
};

/**
 * Express middleware: requireAuth({ roles, consent }). `consent: true` (default) keeps
 * unconsented kids out; pass `consent: false` only for routes locked mode allows (e.g. 7.3's
 * guardian-consent routes).
 */
export const requireAuth = (opts = {}) => async (req, res, next) => {
  try {
    req.user = await userFromToken(bearer(req));
    assertAllowed(req.user, opts);
    next();
  } catch (err) {
    sendError(res, err);
  }
};

/** Socket.IO middleware: every socket (meets, Phase 8) needs a signed-in, consented user. */
export const socketAuth = (opts = {}) => async (socket, next) => {
  try {
    socket.data.user = await userFromToken(socket.handshake.auth?.token);
    assertAllowed(socket.data.user, opts);
    next();
  } catch (err) {
    const e = new Error(err instanceof AuthError ? err.message : 'Something went wrong.');
    e.data = { code: err instanceof AuthError ? err.code : 'SERVER_ERROR' };
    next(e);
  }
};
