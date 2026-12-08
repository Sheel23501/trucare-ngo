import { initializeApp } from 'firebase/app';
import { getAuth, connectAuthEmulator } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator } from 'firebase/firestore';

// TruCare NGO uses its OWN, separate Firebase project `trucare-ngo` (never the Institutions
// project trucare-76365). Config is read from Vite env vars — see .env.example. The web apiKey
// is not a secret, but restrict it by HTTP referrer in the Google Cloud console.
// With VITE_USE_FIREBASE_EMULATORS=true the app always uses the emulator project
// demo-trucare-ngo (what the seed and tests use), even if .env holds the real project id.
// No Analytics: this app is used by children (privacy/safeguarding review needed first).
const env = import.meta.env;

const useEmulators = env.VITE_USE_FIREBASE_EMULATORS === 'true';
const EMULATOR_PROJECT_ID = 'demo-trucare-ngo';

// The trucare-ngo web config is public by design (it ships in every page), so it is the default
// and a fresh clone works without a .env. Safety comes from firestore.rules and an HTTP-referrer
// restriction on the key, not from hiding it. Any VITE_FIREBASE_* env var overrides it.
const TRUCARE_NGO_WEB_CONFIG = {
  apiKey: 'AIzaSyCPf70eFY7mfR_-xnsKUdbLHswlLiSRdzQ',
  authDomain: 'trucare-ngo.firebaseapp.com',
  projectId: 'trucare-ngo',
  storageBucket: 'trucare-ngo.firebasestorage.app',
  messagingSenderId: '110336592182',
  appId: '1:110336592182:web:b1d47cadb74e21f748cb97',
};

const firebaseConfig = {
  apiKey: env.VITE_FIREBASE_API_KEY || TRUCARE_NGO_WEB_CONFIG.apiKey,
  authDomain: env.VITE_FIREBASE_AUTH_DOMAIN || TRUCARE_NGO_WEB_CONFIG.authDomain,
  projectId: useEmulators ? EMULATOR_PROJECT_ID : env.VITE_FIREBASE_PROJECT_ID || TRUCARE_NGO_WEB_CONFIG.projectId,
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET || TRUCARE_NGO_WEB_CONFIG.storageBucket,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID || TRUCARE_NGO_WEB_CONFIG.messagingSenderId,
  appId: env.VITE_FIREBASE_APP_ID || TRUCARE_NGO_WEB_CONFIG.appId,
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);

if (useEmulators) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8080);
  console.info('[TruCare NGO] Using local Firebase emulators (auth :9099, firestore :8080)');
}

export default app;
