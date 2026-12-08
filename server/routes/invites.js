// POST /api/invites/check  { code, role? }  → 200 { ngoName, centreName, role, ... } or 4xx { error, code }
// Public (the joiner has no account yet), so tightly rate-limited against code guessing (step 7.1).
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { checkInvite, InviteError } from '../invites.js';
import { adminApisAvailable } from '../firebaseAdmin.js';

const ROLES = ['kid', 'counsellor'];

export const invitesRouter = () => {
  const router = Router();
  router.use(rateLimit({
    windowMs: 10 * 60_000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: { error: 'Too many tries. Please wait a few minutes and try again.', code: 'RATE_LIMITED' },
  }));

  router.post('/check', async (req, res) => {
    if (!adminApisAvailable()) return res.status(503).json({ error: 'Joining is not available right now.', code: 'SERVICE_UNAVAILABLE' });
    const role = ROLES.includes(req.body?.role) ? req.body.role : 'kid';
    try {
      const invite = await checkInvite(req.body?.code, { role });
      res.json({ ok: true, invite: { ngoName: invite.ngoName, centreName: invite.centreName, role: invite.role } });
    } catch (err) {
      if (err instanceof InviteError) return res.status(err.status).json({ error: err.message, code: err.code });
      console.error('[invites] check failed:', err?.message || err);
      res.status(500).json({ error: 'Something went wrong. Please try again.', code: 'SERVER_ERROR' });
    }
  });
  return router;
};
