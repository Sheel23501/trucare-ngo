// Seed the Firestore + Auth EMULATORS with sample NGO data (step 6.3).
// Done-when: `npm run seed` fills the emulator with one NGO, two centres, two counsellors and
// test kids (plus an example of every other collection, so later steps have data to read).
//
// Safety: this only ever targets the emulators. It defaults the emulator hosts if they are not
// set, and refuses to run if real credentials are present without an emulator host.
import { initializeApp, getApps, cert } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { readFileSync } from 'node:fs';
import { COLLECTIONS, SUBCOLLECTIONS, AGE_BANDS, ageBandFor } from '../src/config/model.js';
import { buildClaims, buildPendingStaffClaims } from '../server/claims.js';
import bcrypt from 'bcryptjs';

// Seeded kids sign in with this PIN on the emulator (step 7.2). Not a secret: emulator data only.
const SEED_PIN = '4826';
// Seeded staff sign in with email + this password on the emulator (step 7.5). Emulator only.
const SEED_STAFF_PASSWORD = 'password123';

const hadEmulator = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9099';

// Refuse to run with real credentials unless an emulator host was explicitly set.
const hasRealCreds = Boolean(process.env.FIREBASE_SERVICE_ACCOUNT_PATH || process.env.GOOGLE_APPLICATION_CREDENTIALS);
if (hasRealCreds && !hadEmulator) {
  console.error('Refusing to seed: real credentials are configured but no FIRESTORE_EMULATOR_HOST was set.');
  console.error('The seed script is for the emulator only. Start `npm run emulators` first.');
  process.exit(1);
}

const PROJECT_ID = process.env.FIREBASE_PROJECT_ID || 'demo-trucare-ngo';
if (!getApps().length) {
  // credential only used if a service-account path is given (and an emulator host was set).
  const saPath = process.env.FIREBASE_SERVICE_ACCOUNT_PATH;
  initializeApp(saPath ? { credential: cert(JSON.parse(readFileSync(saPath, 'utf8'))), projectId: PROJECT_ID } : { projectId: PROJECT_ID });
}
const auth = getAuth();
const db = getFirestore();
const now = Timestamp.now();
const inDays = (d) => Timestamp.fromMillis(Date.now() + d * 86400_000);

// Upsert an Auth user with a fixed uid and set its custom claims.
const upsertUser = async (uid, props, claims) => {
  try {
    await auth.getUser(uid);
    await auth.updateUser(uid, props);
  } catch (e) {
    if (e.code === 'auth/user-not-found') await auth.createUser({ uid, ...props });
    else throw e;
  }
  await auth.setCustomUserClaims(uid, claims);
};

const run = async () => {
  console.log(`Seeding TruCare NGO emulator (project ${PROJECT_ID}, firestore ${process.env.FIRESTORE_EMULATOR_HOST})…`);

  // ---- NGO + two centres ----
  const ngoId = 'ngo-asha';
  const centres = [
    { id: 'centre-north', name: 'North Centre', city: 'Delhi' },
    { id: 'centre-south', name: 'South Centre', city: 'Delhi' },
  ];
  await db.collection(COLLECTIONS.ngos).doc(ngoId).set({
    name: 'Asha Foundation',
    active: true,
    centres,
    helpline: '+91-9152987821',
    createdAt: now,
  });

  // ---- Counsellors (two): one counsellor, one safeguarding lead ----
  const counsellors = [
    { uid: 'cnsl-ravi', name: 'Ravi Kumar', email: 'ravi@asha.test', role: 'counsellor', approved: true, onDuty: true, centreIds: ['centre-north', 'centre-south'] },
    { uid: 'cnsl-maya', name: 'Maya Nair', email: 'maya@asha.test', role: 'safeguarding_lead', approved: true, onDuty: false, centreIds: ['centre-north'] },
  ];
  for (const c of counsellors) {
    await upsertUser(c.uid, { email: c.email, emailVerified: true, displayName: c.name, password: SEED_STAFF_PASSWORD }, buildClaims({ role: c.role, ngoId }));
    await db.collection(COLLECTIONS.counsellors).doc(c.uid).set({
      name: c.name, email: c.email, ngoId, role: c.role, approved: c.approved, onDuty: c.onDuty,
      centreIds: c.centreIds, createdAt: now,
    });
  }

  // A counsellor who joined with a staff invite but isn't approved yet (step 7.5): no role claim.
  await upsertUser('cnsl-new', { email: 'neha@asha.test', emailVerified: false, displayName: 'Neha Singh', password: SEED_STAFF_PASSWORD }, buildPendingStaffClaims({ ngoId }));
  await db.collection(COLLECTIONS.counsellors).doc('cnsl-new').set({
    name: 'Neha Singh', email: 'neha@asha.test', ngoId, role: 'counsellor', approved: false, onDuty: false,
    centreIds: [], createdAt: now,
  });

  // ---- NGO admin (Auth user + claims only; the admin panel is step 9.5) ----
  await upsertUser('admin-asha', { email: 'admin@asha.test', emailVerified: true, displayName: 'Asha Admin', password: SEED_STAFF_PASSWORD }, buildClaims({ role: 'ngo_admin', ngoId }));

  // ---- Kids (test accounts) ----
  // Store only age band + birth year (not full DOB) for privacy. PIN hash is set at join (7.2).
  const kids = [
    { uid: 'kid-0001', username: 'tc-10001', age: 13, centreId: 'centre-north', consented: true, assignedCounsellorId: 'cnsl-ravi' },
    { uid: 'kid-0002', username: 'tc-10002', age: 15, centreId: 'centre-north', consented: true, assignedCounsellorId: null },
    { uid: 'kid-0003', username: 'tc-10003', age: 17, centreId: 'centre-south', consented: false, assignedCounsellorId: null },
  ];
  const thisYear = new Date(now.toDate()).getFullYear();
  for (const k of kids) {
    await upsertUser(k.uid, { displayName: k.username }, buildClaims({ role: 'kid', ngoId, consented: k.consented }));
    await db.collection(COLLECTIONS.kids).doc(k.uid).set({
      username: k.username, ngoId, centreId: k.centreId,
      ageBand: ageBandFor(k.age), birthYear: thisYear - k.age,
      consented: k.consented, assignedCounsellorId: k.assignedCounsellorId,
      status: k.consented ? 'active' : 'locked',
      joinedAt: now,
    });
    // PIN hash and lockout live in a server-only doc (step 6.4): the kid and their counsellor can
    // read kids/{uid}, and a hash of a short PIN is easy to brute-force. Real kids set it at join (7.2).
    await db.collection(COLLECTIONS.kids).doc(k.uid).collection(SUBCOLLECTIONS.private).doc('pin').set({
      pinHash: await bcrypt.hash(SEED_PIN, 10), failedAttempts: 0, lockedUntil: null, pinSetAt: now,
    });
  }

  // ---- Invite codes (kid join codes + a counsellor invite) ----
  const codes = [
    { codeKey: 'tc-kids-001', code: 'TC-KIDS-001', role: 'kid', centreId: 'centre-north', maxUses: 50, uses: 2 },
    { codeKey: 'tc-kids-002', code: 'TC-KIDS-002', role: 'kid', centreId: 'centre-south', maxUses: 50, uses: 1 },
    { codeKey: 'tc-cnsl-001', code: 'TC-CNSL-001', role: 'counsellor', centreId: null, maxUses: 5, uses: 2 },
    // unusable codes, so each "clear message" can be seen on the Join screen (step 7.1)
    { codeKey: 'tc-old-001', code: 'TC-OLD-001', role: 'kid', centreId: 'centre-north', maxUses: 50, uses: 3, expiresAt: inDays(-1) },
    { codeKey: 'tc-full-001', code: 'TC-FULL-001', role: 'kid', centreId: 'centre-south', maxUses: 2, uses: 2 },
    { codeKey: 'tc-off-001', code: 'TC-OFF-001', role: 'kid', centreId: 'centre-north', maxUses: 50, uses: 0, active: false },
  ];
  for (const c of codes) {
    await db.collection(COLLECTIONS.inviteCodes).doc(c.codeKey).set({
      code: c.code, codeKey: c.codeKey, ngoId, role: c.role, centreId: c.centreId,
      maxUses: c.maxUses, uses: c.uses, active: c.active ?? true, expiresAt: c.expiresAt ?? inDays(90), createdAt: now,
    });
  }

  // ---- Guardian consents (server-write only) for the consented kids ----
  for (const k of kids.filter((x) => x.consented)) {
    await db.collection(COLLECTIONS.consents).doc(`consent-${k.uid}`).set({
      kidId: k.uid, ngoId, method: 'otp',
      guardianPhoneMasked: '+91-98XXXXXX21', verifiedAt: now,
      noticeVersion: '2026-12-08', createdAt: now,
    });
  }

  // ---- Talk request (open, from a consented kid) ----
  await db.collection(COLLECTIONS.talkRequests).doc('talk-0001').set({
    kidId: 'kid-0002', ngoId, centreId: 'centre-north',
    status: 'open', assignedCounsellorId: null, claimedBy: null,
    createdAt: now, claimedAt: null, chatId: null,
  });

  // ---- 1:1 chat (kid-0001 ↔ cnsl-ravi) with two messages ----
  const chatId = 'cnsl-ravi_kid-0001';
  await db.collection(COLLECTIONS.chats).doc(chatId).set({
    participants: ['cnsl-ravi', 'kid-0001'], kidId: 'kid-0001', counsellorId: 'cnsl-ravi',
    counsellorName: 'Ravi', // display name copied by the server: kids can't read staff profiles
    ngoId, lastMessage: 'That sounds really hard. I’m here.', lastAt: now, createdAt: now,
  });
  const msgs = db.collection(COLLECTIONS.chats).doc(chatId).collection(SUBCOLLECTIONS.messages);
  await msgs.doc('m1').set({ senderId: 'kid-0001', senderRole: 'kid', text: 'Hi, I’ve been feeling low this week.', createdAt: now });
  await msgs.doc('m2').set({ senderId: 'cnsl-ravi', senderRole: 'counsellor', text: 'That sounds really hard. I’m here.', createdAt: Timestamp.fromMillis(now.toMillis() + 1000) });

  // ---- Meet (scheduled) + a private raise-hand + attendance example ----
  const meetId = 'meet-0001';
  await db.collection(COLLECTIONS.meets).doc(meetId).set({
    topic: 'Managing exam stress', ageBand: '15-16', hostId: 'cnsl-ravi', hostName: 'Ravi', ngoId,
    startAt: inDays(1), durationMin: 45, maxSize: 8, modes: ['text', 'audio'],
    status: 'scheduled', createdAt: now,
  });
  // a second meet for the youngest band, so each kid sees only their own band's meet
  await db.collection(COLLECTIONS.meets).doc('meet-0002').set({
    topic: 'Making and keeping friends', ageBand: '12-14', hostId: 'cnsl-maya', hostName: 'Maya', ngoId,
    startAt: inDays(3), durationMin: 40, maxSize: 8, modes: ['text'],
    status: 'scheduled', createdAt: now,
  });
  await db.collection(COLLECTIONS.meets).doc(meetId).collection(SUBCOLLECTIONS.raiseHands).doc('rh1').set({
    kidId: 'kid-0002', at: now, seenByHost: false,
  });

  // ---- Safeguarding concern (server-write only) + an audit-log entry ----
  await db.collection(COLLECTIONS.concerns).doc('concern-0001').set({
    kidId: 'kid-0003', ngoId, raisedBy: 'cnsl-ravi',
    whatWasSaid: 'Mentioned feeling unsafe at home.', riskLevel: 'medium',
    actionTaken: 'Flagged to safeguarding lead.', status: 'open',
    history: [{ at: now, by: 'cnsl-ravi', action: 'raised', note: 'Initial concern' }],
    createdAt: now,
  });
  await db.collection(COLLECTIONS.auditLog).doc('audit-0001').set({
    ngoId, actorId: 'cnsl-maya', actorRole: 'safeguarding_lead', action: 'view_concern',
    targetType: 'concern', targetId: 'concern-0001', kidId: 'kid-0003', at: now,
  });

  // ---- Summary ----
  const counts = {};
  for (const name of Object.values(COLLECTIONS)) counts[name] = (await db.collection(name).get()).size;
  console.log('Seed complete. Document counts by collection:');
  for (const [k, v] of Object.entries(counts)) console.log(`  ${k}: ${v}`);
  console.log(`  age bands in use: ${AGE_BANDS.join(', ')}`);
  console.log(`  seeded kids sign in as tc-10001 / tc-10002 / tc-10003 with PIN ${SEED_PIN} (emulator only)`);
  console.log(`  seeded staff (ravi@, maya@, neha@ [pending], admin@asha.test) use password ${SEED_STAFF_PASSWORD} (emulator only)`);
};

run().then(() => process.exit(0)).catch((e) => { console.error('Seed failed:', e); process.exit(1); });
