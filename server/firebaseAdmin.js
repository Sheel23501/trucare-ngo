// Firebase Admin init for the NGO server. Separate project from the Institutions app.
// Guarded so the server starts even without credentials (returns adminApisAvailable() === false),
// which lets `npm run server` run before the team supplies a service account. Uses the Firestore
// and Auth emulators when FIRESTORE_EMULATOR_HOST / FIREBASE_AUTH_EMULATOR_HOST are set.
import { initializeApp, cert, applicationDefault, getApps } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { readFileSync } from 'node:fs';

const DEFAULT_PROJECT_ID = 'demo-trucare-ngo';
export const projectId = process.env.FIREBASE_PROJECT_ID || process.env.VITE_FIREBASE_PROJECT_ID || DEFAULT_PROJECT_ID;

let credentialSource = 'none';

const init = () => {
  if (getApps().length) return;
  const saPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
  const emulators = Boolean(process.env.FIREBASE_AUTH_EMULATOR_HOST || process.env.FIRESTORE_EMULATOR_HOST);
  try {
    if (saPath) {
      const sa = JSON.parse(readFileSync(saPath, 'utf8'));
      initializeApp({ credential: cert(sa), projectId: sa.project_id || projectId });
      credentialSource = 'service account file';
    } else if (emulators) {
      initializeApp({ projectId });
      credentialSource = 'emulators';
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
