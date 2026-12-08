// Give a user an NGO role claim (step 6.4). For staff accounts until the admin screens exist.
//   npm run set-role -- <email|uid> <counsellor|safeguarding_lead|ngo_admin> --ngo <ngoId>
// Kids get their claims from the join flow (Phase 7), not from here.
// Needs Firebase Admin: the emulators (FIREBASE_AUTH_EMULATOR_HOST) or FIREBASE_SERVICE_ACCOUNT_PATH.
import 'dotenv/config';
import { adminAuth, describeAdmin } from '../server/firebaseAdmin.js';
import { setNgoClaims } from '../server/roles.js';

const STAFF = ['counsellor', 'safeguarding_lead', 'ngo_admin'];
const args = process.argv.slice(2);
const ngoAt = args.indexOf('--ngo');
const ngoId = ngoAt >= 0 ? args[ngoAt + 1] : null;
const [who, role] = args.filter((_, i) => ngoAt < 0 || (i !== ngoAt && i !== ngoAt + 1));

if (!who || !STAFF.includes(role) || !ngoId) {
  console.error('Usage: npm run set-role -- <email|uid> <counsellor|safeguarding_lead|ngo_admin> --ngo <ngoId>');
  process.exit(1);
}

const run = async () => {
  console.log(describeAdmin());
  const user = who.includes('@') ? await adminAuth().getUserByEmail(who) : await adminAuth().getUser(who);
  const claims = await setNgoClaims(user.uid, { role, ngoId });
  console.log(`Set claims on ${user.uid}:`, claims);
  console.log('The user must sign out and in again (or refresh their ID token) to pick this up.');
};

run().then(() => process.exit(0)).catch((e) => { console.error(e.message || e); process.exit(1); });
