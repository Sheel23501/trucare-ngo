// Kid joining and PIN sign-in routes (step 7.2). Public: the kid has no token yet.
//   POST /api/kids/join     { code, dob: 'YYYY-MM-DD', pin }  → { username, token }
//   POST /api/kids/sign-in  { username, pin }                 → { username, token }
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { joinKid, signInKid, changeKidPin, KidError } from '../kids.js';
import { requireAuth } from '../auth.js';
import { InviteError } from '../invites.js';
import { adminApisAvailable } from '../firebaseAdmin.js';

const limiter = (max, minutes) => rateLimit({
  windowMs: minutes * 60_000, max, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Too many tries. Please wait a few minutes and try again.', code: 'RATE_LIMITED' },
});

const send = (res, err, where) => {
  if (err instanceof KidError || err instanceof InviteError) {
    return res.status(err.status).json({ error: err.message, code: err.code, ...(err.extra || {}) });
  }
  console.error(`[kids] ${where} failed:`, err?.code || err?.message || err);
  return res.status(500).json({ error: 'Something went wrong. Please try again.', code: 'SERVER_ERROR' });
};

// Per-IP limits are generous because a whole class often joins from one centre's Wi-Fi; the
// per-account PIN lockout (server/kids.js) is what stops PIN guessing.
export const kidsRouter = ({ joinPerHour = 60, signInPer10Min = 100 } = {}) => {
  const router = Router();
  router.use((req, res, next) => (adminApisAvailable() ? next()
    : res.status(503).json({ error: 'Joining is not available right now.', code: 'SERVICE_UNAVAILABLE' })));

  router.post('/join', limiter(joinPerHour, 60), async (req, res) => {
    try {
      const { username, token } = await joinKid({ code: req.body?.code, dob: req.body?.dob, pin: req.body?.pin });
      res.status(201).json({ username, token });
    } catch (err) { send(res, err, 'join'); }
  });

  router.post('/sign-in', limiter(signInPer10Min, 10), async (req, res) => {
    try {
      const { username, token, mustChangePin } = await signInKid({ username: req.body?.username, pin: req.body?.pin });
      res.json({ username, token, mustChangePin });
    } catch (err) { send(res, err, 'sign-in'); }
  });
  // A signed-in kid sets a new PIN (after a staff reset). Allowed in locked mode.
  router.post('/me/pin', limiter(signInPer10Min, 10), requireAuth({ roles: ['kid'], consent: false }), async (req, res) => {
    try {
      await changeKidPin(req.user.uid, req.body?.pin);
      res.json({ ok: true });
    } catch (err) { send(res, err, 'change-pin'); }
  });
  return router;
};
