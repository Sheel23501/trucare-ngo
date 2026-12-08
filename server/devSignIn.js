// DEV ONLY (step 6.5): sign in as a seeded emulator user until real sign-in exists
// (kid PIN in 7.2, counsellor email in 7.5). The route is only registered when the Auth emulator
// is configured, NODE_ENV is not production and Firebase Admin runs on the emulators with no real
// credential loaded (firebaseAdmin.js never loads one when emulator hosts are set, even if .env
// names a service account), so it can never mint tokens for a real Firebase project. With the
// Auth emulator, custom tokens are unsigned.
import { adminAuth, adminOnEmulators } from './firebaseAdmin.js';

export const devSignInEnabled = () =>
  Boolean(process.env.FIREBASE_AUTH_EMULATOR_HOST)
  && process.env.NODE_ENV !== 'production'
  && adminOnEmulators();

export const registerDevSignIn = (app) => {
  if (!devSignInEnabled()) return false;

  // Seeded accounts to pick from (uid, name, role) — no secrets.
  app.get('/api/dev/accounts', async (req, res) => {
    const { users } = await adminAuth().listUsers(100);
    res.json(users
      .filter((u) => u.customClaims?.role)
      .map((u) => ({ uid: u.uid, name: u.displayName || u.email || u.uid, role: u.customClaims.role, consented: u.customClaims.consented }))
      .sort((a, b) => a.role.localeCompare(b.role) || a.uid.localeCompare(b.uid)));
  });

  app.post('/api/dev/sign-in', async (req, res) => {
    const uid = String(req.body?.uid || '');
    try {
      await adminAuth().getUser(uid); // only existing emulator users
      res.json({ token: await adminAuth().createCustomToken(uid) });
    } catch {
      res.status(404).json({ error: 'No such emulator user' });
    }
  });
  return true;
};
