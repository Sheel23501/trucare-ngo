import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';

// TruCare NGO uses its OWN, separate Firebase project (never the Institutions project
// trucare-76365). Config is read from Vite env vars — see .env.example. The web apiKey is
// not a secret, but restrict it by HTTP referrer in the Google Cloud console.
// The real project is supplied by the team (see NOTES.md "Waiting on the team"); until then,
// run against the local emulators with VITE_USE_FIREBASE_EMULATORS=true.
const env = import.meta.env;

const useEmulators = env.VITE_USE_FIREBASE_EMULATORS === 'true';

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || (useEmulators ? 'demo-api-key' : ''),
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || '',
  projectId: env.VITE_FIREBASE_PROJECT_ID || (useEmulators ? 'demo-trucare-ngo' : ''),
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || '',
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
  appId: env.VITE_FIREBASE_APP_ID || '',
};

if (!firebaseConfig.apiKey) {
  console.warn('[TruCare NGO] VITE_FIREBASE_API_KEY is not set. Sign-in will fail. Copy .env.example to .env and fill it in, or run with VITE_USE_FIREBASE_EMULATORS=true.');
}

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);

if (useEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  console.info('[TruCare NGO] Using local Firebase emulators (auth :9099, firestore :8080)');
}

export default app;
