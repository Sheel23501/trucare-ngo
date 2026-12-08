// Counsellor account routes (step 7.5).
//   POST /api/staff/join                          public: { code, name, email, password }
//   POST /api/staff/invites                       ngo_admin: make a single-use counsellor invite
//   POST /api/staff/counsellors/:uid/approve      ngo_admin: approve a pending counsellor
//   POST /api/staff/kids/:kidId/reset-pin         assigned counsellor/lead or ngo_admin
// Staff sign in with email + password on the client (Firebase Auth), not here.
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { joinCounsellor, createStaffInvite, approveCounsellor, resetKidPin, StaffError } from '../staff.js';
import { InviteError } from '../invites.js';
import { KidError } from '../kids.js';
import { requireAuth } from '../auth.js';
import { adminApisAvailable } from '../firebaseAdmin.js';

const limiter = (max, minutes) => rateLimit({
  windowMs: minutes * 60_000, max, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Too many tries. Please wait a few minutes and try again.', code: 'RATE_LIMITED' },
});

const send = (res, err, where) => {
  if (err instanceof StaffError || err instanceof InviteError || err instanceof KidError) {
    return res.status(err.status).json({ error: err.message, code: err.code });
  }
  console.error(`[staff] ${where} failed:`, err?.code || err?.message || err);
  return res.status(500).json({ error: 'Something went wrong. Please try again.', code: 'SERVER_ERROR' });
};

export const staffRouter = ({ joinPerHour = 30 } = {}) => {
  const router = Router();
  router.use((req, res, next) => (adminApisAvailable() ? next()
    : res.status(503).json({ error: 'This is not available right now.', code: 'SERVICE_UNAVAILABLE' })));

  router.post('/join', limiter(joinPerHour, 60), async (req, res) => {
    try {
      await joinCounsellor({ code: req.body?.code, name: req.body?.name, email: req.body?.email, password: req.body?.password });
      res.status(201).json({ ok: true, approved: false });
    } catch (err) { send(res, err, 'join'); }
  });

  router.post('/invites', requireAuth({ roles: ['ngo_admin'] }), async (req, res) => {
    try {
      res.status(201).json(await createStaffInvite(req.user));
    } catch (err) { send(res, err, 'invite'); }
  });

  router.post('/counsellors/:uid/approve', requireAuth({ roles: ['ngo_admin'] }), async (req, res) => {
    try {
      res.json(await approveCounsellor(req.user, req.params.uid));
    } catch (err) { send(res, err, 'approve'); }
  });

  router.post('/kids/:kidId/reset-pin', requireAuth({ roles: ['counsellor', 'safeguarding_lead', 'ngo_admin'] }), async (req, res) => {
    try {
      res.json(await resetKidPin(req.user, req.params.kidId));
    } catch (err) { send(res, err, 'reset-pin'); }
  });
  return router;
};
