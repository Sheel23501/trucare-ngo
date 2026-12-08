// Firebase Admin init for the NGO server. Separate project from the Institutions app.
// Guarded so the server starts even without credentials (returns adminApisAvailable() === false),
// which lets `npm run server` run before the team supplies a service account. Uses the Firestore
// and Auth emulators when FIRESTORE_EMULATOR_HOST / FIREBASE_AUTH_EMULATOR_HOST are set.
import { initializeApp, cert, applicationDefault, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const DEFAULT_PROJECT_ID = 'demo-trucare-ngo';
// Where a teammate drops the trucare-ngo service-account key after cloning. The secrets/ folder is
// git-ignored: the key is shared privately, never committed. FIREBASE_SERVICE_ACCOUNT_PATH overrides.
export const DEFAULT_SERVICE_ACCOUNT_PATH = fileURLToPath(new URL('../secrets/trucare-ngo-service-account.json', import.meta.url));
const serviceAccountPath = () =>
  process.env.FIREBASE_SERVICE_ACCOUNT_PATH || (existsSync(DEFAULT_SERVICE_ACCOUNT_PATH) ? DEFAULT_SERVICE_ACCOUNT_PATH : '');
const usingEmulators = Boolean(process.env.FIREBASE_AUTH_EMULATOR_HOST || process.env.FIRESTORE_EMULATOR_HOST);
// Under the emulators, ignore the frontend's real project id in .env (VITE_FIREBASE_PROJECT_ID)
// so the server shares data with the seed and the browser (both demo-trucare-ngo).
export const projectId = process.env.FIREBASE_PROJECT_ID ||
  (usingEmulators ? DEFAULT_PROJECT_ID : process.env.VITE_FIREBASE_PROJECT_ID || 'trucare-ngo');

let credentialSource = 'none';

const init = () => {
  if (getApps().length) return;
  const saPath = serviceAccountPath();
  try {
    // Emulators win over real credentials: .env may hold the trucare-ngo service account, but a
    // run with emulator hosts set must never load a real key (so it can't touch or mint tokens
    // for the real project).
    if (usingEmulators) {
      initializeApp({ projectId });
      credentialSource = 'emulators';
    } else if (saPath) {
      const sa = JSON.parse(readFileSync(saPath, 'utf8'));
      initializeApp({ credential: cert(sa), projectId: sa.project_id || projectId });
      credentialSource = 'service account file';
    } else if (process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.FIREBASE_ADMIN_USE_ADC === 'true') {
      initializeApp({ credential: applicationDefault(), projectId });
      credentialSource = 'application default';
    } else {
      // No credentials: start the app anyway so the server boots; admin calls are disabled.
      initializeApp({ projectId });
      credentialSource = 'none';
    }
  } catch (err) {
    console.error('[TruCare NGO] Firebase Admin init failed:', err?.message || err);
    if (!getApps().length) initializeApp({ projectId });
    credentialSource = 'none';
  }
};

init();

// True only when Admin is running against the emulators with no real credential loaded.
export const adminOnEmulators = () => credentialSource === 'emulators';

export const adminApisAvailable = () =>
  credentialSource === 'service account file' ||
  credentialSource === 'application default' ||
  Boolean(process.env.FIREBASE_AUTH_EMULATOR_HOST && process.env.FIRESTORE_EMULATOR_HOST);

export const describeAdmin = () => {
  const emu = [];
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST) emu.push(`auth@${process.env.FIREBASE_AUTH_EMULATOR_HOST}`);
  if (process.env.FIRESTORE_EMULATOR_HOST) emu.push(`firestore@${process.env.FIRESTORE_EMULATOR_HOST}`);
  return `Firebase Admin: project ${projectId} (${credentialSource}${emu.length ? `; ${emu.join(', ')}` : ''}; admin APIs ${adminApisAvailable() ? 'available' : 'unavailable'})`;
};

export const adminAuth = () => getAuth();
export const adminDb = () => getFirestore();
