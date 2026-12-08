// TruCare NGO Firestore rules tests (step 6.4).
// Run: npm run test:rules   (starts the Firestore emulator, runs this file, stops it)
// Needs firebase-tools and Java 11+.
//
// Users sign in with the claims the server sets (server/claims.js). Each test does one read or
// write and asserts that the rules allow or deny it.
import { readFileSync } from 'node:fs';
import { after, before, beforeEach, describe, test } from 'node:test';
import { initializeTestEnvironment, assertFails, assertSucceeds } from '@firebase/rules-unit-testing';
import {
  doc, getDoc, getDocs, setDoc, updateDoc, deleteDoc, addDoc, collection, query, where, serverTimestamp,
} from 'firebase/firestore';
import { buildClaims, buildPendingStaffClaims } from '../server/claims.js';
import { refs, queries } from '../src/services/queries.js';

const PROJECT_ID = 'demo-trucare-ngo';
const NGO = 'ngo-asha';
const OTHER_NGO = 'ngo-other';

// uids
const KID_A = 'kidA';            // 13, consented, assigned to RAVI
const KID_B = 'kidB';            // 15, consented, unassigned
const KID_NEW = 'kidNew';        // 17, NOT consented
const KID_X = 'kidX';            // other NGO, consented, 15
const RAVI = 'ravi';             // counsellor, hosts the 15-16 meet
const MAYA = 'maya';             // safeguarding lead
const ADMIN = 'ngoAdmin';
const CNSL_X = 'cnslX';          // counsellor in the other NGO
const ADMIN_X = 'adminX';

const CHAT_A = `${RAVI}_${KID_A}`;
const MEET_15 = 'meet15';        // ageBand 15-16, host RAVI
const MEET_12 = 'meet12';        // ageBand 12-14, host MAYA

let env;
const as = (uid, claims) => env.authenticatedContext(uid, claims).firestore();
const kid = (uid, ngoId = NGO, consented = true) => as(uid, buildClaims({ role: 'kid', ngoId, consented }));
const staff = (uid, role, ngoId = NGO) => as(uid, buildClaims({ role, ngoId }));
const kidA = () => kid(KID_A);
const kidB = () => kid(KID_B);
const kidNew = () => kid(KID_NEW, NGO, false);
const kidX = () => kid(KID_X, OTHER_NGO);
const ravi = () => staff(RAVI, 'counsellor');
const maya = () => staff(MAYA, 'safeguarding_lead');
const ngoAdmin = () => staff(ADMIN, 'ngo_admin');
const cnslX = () => staff(CNSL_X, 'counsellor', OTHER_NGO);
const adminX = () => staff(ADMIN_X, 'ngo_admin', OTHER_NGO);
const signedOut = () => env.unauthenticatedContext().firestore();
const noClaims = () => as('stranger', {});

before(async () => {
  env = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: { rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8') },
  });
});

after(async () => { await env?.cleanup(); });

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    const at = new Date('2026-12-08T10:00:00Z');
    await setDoc(doc(db, 'ngos', NGO), { name: 'Asha', centres: [{ id: 'c1' }] });
    await setDoc(doc(db, 'ngos', OTHER_NGO), { name: 'Other', centres: [] });

    const kids = [
      [KID_A, NGO, '12-14', true, RAVI],
      [KID_B, NGO, '15-16', true, null],
      [KID_NEW, NGO, '17-18', false, null],
      [KID_X, OTHER_NGO, '15-16', true, CNSL_X],
    ];
    for (const [id, ngoId, ageBand, consented, assignedCounsellorId] of kids) {
      await setDoc(doc(db, 'kids', id), { username: `tc-${id}`, ngoId, centreId: 'c1', ageBand, consented, assignedCounsellorId });
      await setDoc(doc(db, 'kids', id, 'private', 'pin'), { pinHash: 'x', failedAttempts: 0, lockedUntil: null });
    }

    await setDoc(doc(db, 'counsellors', RAVI), { name: 'Ravi', email: 'r@a.test', ngoId: NGO, role: 'counsellor', approved: true, onDuty: false });
    await setDoc(doc(db, 'counsellors', MAYA), { name: 'Maya', email: 'm@a.test', ngoId: NGO, role: 'safeguarding_lead', approved: true, onDuty: false });
    await setDoc(doc(db, 'counsellors', CNSL_X), { name: 'X', email: 'x@o.test', ngoId: OTHER_NGO, role: 'counsellor', approved: true, onDuty: true });

    await setDoc(doc(db, 'inviteCodes', 'tc-kids-001'), { code: 'TC-KIDS-001', ngoId: NGO, role: 'kid' });
    await setDoc(doc(db, 'inviteCodes', 'tc-other-001'), { code: 'TC-OTHER-001', ngoId: OTHER_NGO, role: 'kid' });
    await setDoc(doc(db, 'consents', `consent-${KID_A}`), { kidId: KID_A, ngoId: NGO, method: 'otp' });
    await setDoc(doc(db, 'consents', `consent-${KID_X}`), { kidId: KID_X, ngoId: OTHER_NGO, method: 'otp' });

    await setDoc(doc(db, 'talkRequests', 'tB'), { kidId: KID_B, ngoId: NGO, centreId: 'c1', status: 'open', assignedCounsellorId: null, claimedBy: null, createdAt: at, claimedAt: null, chatId: null });
    await setDoc(doc(db, 'talkRequests', 'tX'), { kidId: KID_X, ngoId: OTHER_NGO, centreId: 'c1', status: 'open', assignedCounsellorId: null, claimedBy: null, createdAt: at, claimedAt: null, chatId: null });

    await setDoc(doc(db, 'chats', CHAT_A), { participants: [RAVI, KID_A], kidId: KID_A, counsellorId: RAVI, ngoId: NGO });
    await setDoc(doc(db, 'chats', CHAT_A, 'messages', 'm1'), { senderId: KID_A, senderRole: 'kid', text: 'hi', createdAt: at });

    await setDoc(doc(db, 'meets', MEET_15), { topic: 'Exams', ageBand: '15-16', hostId: RAVI, ngoId: NGO, status: 'scheduled' });
    await setDoc(doc(db, 'meets', MEET_12), { topic: 'Friends', ageBand: '12-14', hostId: MAYA, ngoId: NGO, status: 'scheduled' });
    await setDoc(doc(db, 'meets', 'meetX'), { topic: 'Other', ageBand: '15-16', hostId: CNSL_X, ngoId: OTHER_NGO, status: 'scheduled' });
    await setDoc(doc(db, 'meets', MEET_15, 'raiseHands', 'rh1'), { kidId: KID_B, at, seenByHost: false });
    await setDoc(doc(db, 'meets', MEET_15, 'attendance', KID_B), { joinedAt: at });
    await setDoc(doc(db, 'meets', MEET_15, 'attendance', 'someoneElse'), { joinedAt: at });

    await setDoc(doc(db, 'concerns', 'c1'), { kidId: KID_NEW, ngoId: NGO, riskLevel: 'medium', status: 'open' });
    await setDoc(doc(db, 'auditLog', 'a1'), { ngoId: NGO, actorId: MAYA, action: 'view_concern', kidId: KID_NEW });
    await setDoc(doc(db, 'auditLog', 'aX'), { ngoId: OTHER_NGO, actorId: CNSL_X, action: 'view_chat', kidId: KID_X });
  });
});

const newTalkRequest = (kidId, extra = {}) => ({
  kidId, ngoId: NGO, centreId: 'c1', status: 'open', assignedCounsellorId: null, claimedBy: null,
  createdAt: serverTimestamp(), claimedAt: null, chatId: null, ...extra,
});
const newMessage = (senderId, senderRole, extra = {}) => ({ senderId, senderRole, text: 'hello', createdAt: serverTimestamp(), ...extra });

describe('kids: own data only', () => {
  test('kid A reads their own profile', async () => {
    await assertSucceeds(getDoc(doc(kidA(), 'kids', KID_A)));
  });
  test("kid A can't read kid B", async () => {
    await assertFails(getDoc(doc(kidA(), 'kids', KID_B)));
  });
  test("kid A can't list kids", async () => {
    await assertFails(getDocs(query(collection(kidA(), 'kids'), where('ngoId', '==', NGO))));
  });
  test("kid can't read their own PIN hash", async () => {
    await assertFails(getDoc(doc(kidA(), 'kids', KID_A, 'private', 'pin')));
  });
  test("kid can't change their own profile (consent, assignment)", async () => {
    await assertFails(updateDoc(doc(kidA(), 'kids', KID_A), { consented: true }));
    await assertFails(updateDoc(doc(kidA(), 'kids', KID_A), { assignedCounsellorId: MAYA }));
  });
  test('kid reads their own NGO, not another', async () => {
    await assertSucceeds(getDoc(doc(kidA(), 'ngos', NGO)));
    await assertFails(getDoc(doc(kidA(), 'ngos', OTHER_NGO)));
  });
  test("kid can't read counsellor profiles, consents, concerns, audit log or invite codes", async () => {
    const db = kidA();
    await assertFails(getDoc(doc(db, 'counsellors', RAVI)));
    await assertFails(getDoc(doc(db, 'consents', `consent-${KID_A}`)));
    await assertFails(getDoc(doc(db, 'concerns', 'c1')));
    await assertFails(getDoc(doc(db, 'auditLog', 'a1')));
    await assertFails(getDoc(doc(db, 'inviteCodes', 'tc-kids-001')));
  });
  test("a kid whose claim says another NGO can't read a kid doc in this NGO", async () => {
    await assertFails(getDoc(doc(kid(KID_A, OTHER_NGO), 'kids', KID_A)));
  });
});

describe('unconsented kid sees nothing', () => {
  const reads = [
    ['own kid profile', (db) => getDoc(doc(db, 'kids', KID_NEW))],
    ['own NGO', (db) => getDoc(doc(db, 'ngos', NGO))],
    ['a meet in their band', (db) => getDocs(query(collection(db, 'meets'), where('ngoId', '==', NGO), where('ageBand', '==', '17-18')))],
    ['their talk requests', (db) => getDocs(query(collection(db, 'talkRequests'), where('kidId', '==', KID_NEW), where('ngoId', '==', NGO)))],
    ['a chat', (db) => getDoc(doc(db, 'chats', CHAT_A))],
    ['counsellors', (db) => getDoc(doc(db, 'counsellors', RAVI))],
    ['concerns about them', (db) => getDoc(doc(db, 'concerns', 'c1'))],
    ['consents', (db) => getDoc(doc(db, 'consents', `consent-${KID_A}`))],
  ];
  for (const [label, read] of reads) {
    test(`unconsented kid can't read ${label}`, async () => { await assertFails(read(kidNew())); });
  }
  test("unconsented kid can't open a talk request", async () => {
    await assertFails(addDoc(collection(kidNew(), 'talkRequests'), newTalkRequest(KID_NEW)));
  });
  test('the same kid reads their profile once the consent claim is set', async () => {
    await assertSucceeds(getDoc(doc(kid(KID_NEW, NGO, true), 'kids', KID_NEW)));
  });
});

describe('meets by age band', () => {
  test('kid reads a meet in their own band', async () => {
    await assertSucceeds(getDoc(doc(kidB(), 'meets', MEET_15)));
  });
  test("kid can't read a meet in another band", async () => {
    await assertFails(getDoc(doc(kidB(), 'meets', MEET_12)));
  });
  test('kid lists meets filtered to own NGO and band', async () => {
    await assertSucceeds(getDocs(query(collection(kidB(), 'meets'), where('ngoId', '==', NGO), where('ageBand', '==', '15-16'))));
  });
  test("kid can't list meets without the band filter", async () => {
    await assertFails(getDocs(query(collection(kidB(), 'meets'), where('ngoId', '==', NGO))));
  });
  test("kid in another NGO can't read a same-band meet here", async () => {
    await assertFails(getDoc(doc(kidX(), 'meets', MEET_15)));
  });
  test("kid can't create or edit meets", async () => {
    await assertFails(setDoc(doc(kidB(), 'meets', 'mine'), { topic: 't', ageBand: '15-16', hostId: KID_B, ngoId: NGO }));
    await assertFails(updateDoc(doc(kidB(), 'meets', MEET_15), { topic: 'changed' }));
  });
});

describe('raise-hands go only to the host', () => {
  test('kid raises a hand in a meet of their band', async () => {
    await assertSucceeds(addDoc(collection(kidB(), 'meets', MEET_15, 'raiseHands'), { kidId: KID_B, at: serverTimestamp(), seenByHost: false }));
  });
  test("kid can't raise a hand in another band's meet", async () => {
    await assertFails(addDoc(collection(kidA(), 'meets', MEET_15, 'raiseHands'), { kidId: KID_A, at: serverTimestamp(), seenByHost: false }));
  });
  test("kid can't raise a hand as someone else", async () => {
    await assertFails(addDoc(collection(kidB(), 'meets', MEET_15, 'raiseHands'), { kidId: KID_A, at: serverTimestamp(), seenByHost: false }));
  });
  test("kids can't read raise-hands, not even their own", async () => {
    await assertFails(getDoc(doc(kidB(), 'meets', MEET_15, 'raiseHands', 'rh1')));
    await assertFails(getDocs(collection(kidB(), 'meets', MEET_15, 'raiseHands')));
  });
  test('the host reads raise-hands', async () => {
    await assertSucceeds(getDocs(collection(ravi(), 'meets', MEET_15, 'raiseHands')));
  });
  test("another counsellor in the NGO can't read them", async () => {
    await assertFails(getDocs(collection(maya(), 'meets', MEET_15, 'raiseHands')));
  });
  test("the NGO admin can't read them", async () => {
    await assertFails(getDocs(collection(ngoAdmin(), 'meets', MEET_15, 'raiseHands')));
  });
  test('the host may only mark a hand seen', async () => {
    await assertSucceeds(updateDoc(doc(ravi(), 'meets', MEET_15, 'raiseHands', 'rh1'), { seenByHost: true }));
    await assertFails(updateDoc(doc(ravi(), 'meets', MEET_15, 'raiseHands', 'rh1'), { kidId: KID_A }));
  });
  test('attendance: host sees all, a kid only their own', async () => {
    await assertSucceeds(getDocs(collection(ravi(), 'meets', MEET_15, 'attendance')));
    await assertSucceeds(getDoc(doc(kidB(), 'meets', MEET_15, 'attendance', KID_B)));
    await assertFails(getDoc(doc(kidB(), 'meets', MEET_15, 'attendance', 'someoneElse')));
    await assertFails(setDoc(doc(kidB(), 'meets', MEET_15, 'attendance', KID_B), { joinedAt: new Date() }));
  });
});

describe('talk requests', () => {
  test('consented kid opens a request for themselves', async () => {
    await assertSucceeds(addDoc(collection(kidB(), 'talkRequests'), newTalkRequest(KID_B)));
  });
  test("kid can't open one for another kid, pre-claimed, or for another NGO", async () => {
    await assertFails(addDoc(collection(kidB(), 'talkRequests'), newTalkRequest(KID_A)));
    await assertFails(addDoc(collection(kidB(), 'talkRequests'), newTalkRequest(KID_B, { status: 'claimed', claimedBy: RAVI })));
    await assertFails(addDoc(collection(kidB(), 'talkRequests'), newTalkRequest(KID_B, { ngoId: OTHER_NGO })));
    await assertFails(addDoc(collection(kidB(), 'talkRequests'), newTalkRequest(KID_B, { riskLevel: 'high' })));
  });
  test('kid reads their own request but not another kid’s', async () => {
    await assertSucceeds(getDoc(doc(kidB(), 'talkRequests', 'tB')));
    await assertFails(getDoc(doc(kidA(), 'talkRequests', 'tB')));
  });
  test('counsellor lists their NGO queue', async () => {
    await assertSucceeds(getDocs(query(collection(ravi(), 'talkRequests'), where('ngoId', '==', NGO), where('status', '==', 'open'))));
  });
  test("counsellor can't list all queues or read another NGO's request", async () => {
    await assertFails(getDocs(collection(ravi(), 'talkRequests')));
    await assertFails(getDoc(doc(ravi(), 'talkRequests', 'tX')));
  });
  test('claiming a request is server-only', async () => {
    await assertFails(updateDoc(doc(ravi(), 'talkRequests', 'tB'), { status: 'claimed', claimedBy: RAVI }));
    await assertFails(deleteDoc(doc(kidB(), 'talkRequests', 'tB')));
  });
});

describe('counsellors: assigned kids only', () => {
  test('counsellor reads a kid assigned to them', async () => {
    await assertSucceeds(getDoc(doc(ravi(), 'kids', KID_A)));
  });
  test("counsellor can't read an unassigned kid", async () => {
    await assertFails(getDoc(doc(ravi(), 'kids', KID_B)));
  });
  test("safeguarding lead can't read kids who aren't assigned to them", async () => {
    await assertFails(getDoc(doc(maya(), 'kids', KID_A)));
  });
  test('counsellor lists only their own kids', async () => {
    await assertSucceeds(getDocs(query(collection(ravi(), 'kids'), where('ngoId', '==', NGO), where('assignedCounsellorId', '==', RAVI))));
    await assertFails(getDocs(query(collection(ravi(), 'kids'), where('ngoId', '==', NGO))));
  });
  test("counsellor can't read a kid's PIN hash", async () => {
    await assertFails(getDoc(doc(ravi(), 'kids', KID_A, 'private', 'pin')));
  });
  test("counsellor in another NGO can't read this NGO's kids, queue or chats", async () => {
    await assertFails(getDoc(doc(cnslX(), 'kids', KID_A)));
    await assertFails(getDocs(query(collection(cnslX(), 'talkRequests'), where('ngoId', '==', NGO))));
    await assertFails(getDoc(doc(cnslX(), 'chats', CHAT_A)));
  });
  test('counsellor toggles only their own on-duty flag', async () => {
    await assertSucceeds(updateDoc(doc(ravi(), 'counsellors', RAVI), { onDuty: true }));
    await assertFails(updateDoc(doc(ravi(), 'counsellors', RAVI), { approved: false }));
    await assertFails(updateDoc(doc(ravi(), 'counsellors', RAVI), { role: 'safeguarding_lead' }));
    await assertFails(updateDoc(doc(ravi(), 'counsellors', MAYA), { onDuty: true }));
  });
  test('NGO staff read colleagues; other NGOs don’t', async () => {
    await assertSucceeds(getDoc(doc(maya(), 'counsellors', RAVI)));
    await assertSucceeds(getDoc(doc(ngoAdmin(), 'counsellors', RAVI)));
    await assertFails(getDoc(doc(cnslX(), 'counsellors', RAVI)));
  });
});

describe('1:1 chats', () => {
  test('kid and counsellor in the chat read it and its messages', async () => {
    await assertSucceeds(getDoc(doc(kidA(), 'chats', CHAT_A)));
    await assertSucceeds(getDocs(collection(kidA(), 'chats', CHAT_A, 'messages')));
    await assertSucceeds(getDocs(collection(ravi(), 'chats', CHAT_A, 'messages')));
  });
  test("other kids and counsellors can't read it", async () => {
    await assertFails(getDoc(doc(kidB(), 'chats', CHAT_A)));
    await assertFails(getDocs(collection(kidB(), 'chats', CHAT_A, 'messages')));
    await assertFails(getDocs(collection(maya(), 'chats', CHAT_A, 'messages')));
    await assertFails(getDocs(collection(ngoAdmin(), 'chats', CHAT_A, 'messages')));
  });
  test('participants send messages as themselves', async () => {
    await assertSucceeds(addDoc(collection(kidA(), 'chats', CHAT_A, 'messages'), newMessage(KID_A, 'kid')));
    await assertSucceeds(addDoc(collection(ravi(), 'chats', CHAT_A, 'messages'), newMessage(RAVI, 'counsellor')));
  });
  test("no spoofed sender, role, extra fields, empty or huge text", async () => {
    const msgs = collection(kidA(), 'chats', CHAT_A, 'messages');
    await assertFails(addDoc(msgs, newMessage(RAVI, 'counsellor')));
    await assertFails(addDoc(msgs, newMessage(KID_A, 'counsellor')));
    await assertFails(addDoc(msgs, newMessage(KID_A, 'kid', { risk: 'high' })));
    await assertFails(addDoc(msgs, newMessage(KID_A, 'kid', { text: '' })));
    await assertFails(addDoc(msgs, newMessage(KID_A, 'kid', { text: 'x'.repeat(2001) })));
  });
  test("outsiders can't post; nobody edits or deletes messages", async () => {
    await assertFails(addDoc(collection(kidB(), 'chats', CHAT_A, 'messages'), newMessage(KID_B, 'kid')));
    await assertFails(updateDoc(doc(kidA(), 'chats', CHAT_A, 'messages', 'm1'), { text: 'edited' }));
    await assertFails(deleteDoc(doc(ravi(), 'chats', CHAT_A, 'messages', 'm1')));
  });
  test('chats are created by the server only', async () => {
    await assertFails(setDoc(doc(ravi(), 'chats', `${RAVI}_${KID_B}`), { participants: [RAVI, KID_B], kidId: KID_B, counsellorId: RAVI, ngoId: NGO }));
  });
});

describe('server-write-only collections', () => {
  const everyone = [['kid', kidA], ['counsellor', ravi], ['safeguarding lead', maya], ['NGO admin', ngoAdmin]];
  for (const [who, db] of everyone) {
    test(`${who} can't write consents, concerns or the audit log`, async () => {
      await assertFails(setDoc(doc(db(), 'consents', 'new'), { kidId: KID_B, ngoId: NGO }));
      await assertFails(updateDoc(doc(db(), 'consents', `consent-${KID_A}`), { method: 'none' }));
      await assertFails(setDoc(doc(db(), 'concerns', 'new'), { kidId: KID_B, ngoId: NGO }));
      await assertFails(updateDoc(doc(db(), 'concerns', 'c1'), { status: 'closed' }));
      await assertFails(setDoc(doc(db(), 'auditLog', 'new'), { ngoId: NGO, action: 'x' }));
      await assertFails(deleteDoc(doc(db(), 'auditLog', 'a1')));
    });
  }
  test('concerns are not readable by clients at all (read via the server, audited)', async () => {
    await assertFails(getDoc(doc(maya(), 'concerns', 'c1')));
    await assertFails(getDoc(doc(ngoAdmin(), 'concerns', 'c1')));
  });
  test('audit log: NGO admin and safeguarding lead read their NGO’s; counsellors and other NGOs don’t', async () => {
    await assertSucceeds(getDoc(doc(ngoAdmin(), 'auditLog', 'a1')));
    await assertSucceeds(getDoc(doc(maya(), 'auditLog', 'a1')));
    await assertFails(getDoc(doc(ravi(), 'auditLog', 'a1')));
    await assertFails(getDoc(doc(adminX(), 'auditLog', 'a1')));
  });
  test('consents: NGO admin reads their NGO’s only', async () => {
    await assertSucceeds(getDoc(doc(ngoAdmin(), 'consents', `consent-${KID_A}`)));
    await assertFails(getDoc(doc(ngoAdmin(), 'consents', `consent-${KID_X}`)));
    await assertFails(getDoc(doc(ravi(), 'consents', `consent-${KID_A}`)));
  });
  test('invite codes: NGO admin reads their NGO’s only; nobody writes', async () => {
    await assertSucceeds(getDoc(doc(ngoAdmin(), 'inviteCodes', 'tc-kids-001')));
    await assertFails(getDoc(doc(ngoAdmin(), 'inviteCodes', 'tc-other-001')));
    await assertFails(getDoc(doc(ravi(), 'inviteCodes', 'tc-kids-001')));
    await assertFails(setDoc(doc(ngoAdmin(), 'inviteCodes', 'new'), { code: 'NEW', ngoId: NGO, role: 'kid' }));
  });
});

describe('no claims, no access', () => {
  for (const [who, db] of [['signed-out user', signedOut], ['signed-in user with no role', noClaims]]) {
    test(`${who} reads nothing`, async () => {
      await assertFails(getDoc(doc(db(), 'ngos', NGO)));
      await assertFails(getDoc(doc(db(), 'kids', KID_A)));
      await assertFails(getDoc(doc(db(), 'meets', MEET_15)));
      await assertFails(getDoc(doc(db(), 'counsellors', RAVI)));
      await assertFails(getDocs(query(collection(db(), 'talkRequests'), where('ngoId', '==', NGO))));
    });
  }
  test('a role claim without an ngoId gives nothing', async () => {
    const db = as('weird', { role: 'counsellor' });
    await assertFails(getDoc(doc(db, 'kids', KID_A)));
    await assertFails(getDocs(query(collection(db, 'talkRequests'), where('ngoId', '==', NGO))));
  });
  test('unknown collections are denied', async () => {
    await assertFails(getDoc(doc(ravi(), 'anything', 'x')));
    await assertFails(setDoc(doc(kidA(), 'anything', 'x'), { a: 1 }));
  });
});

// Step 6.5: the exact reads the screens make (src/services/queries.js), as each role.
describe('screen queries', () => {
  test('kid home: profile, NGO, own-band meets, own requests, own chats, chat messages', async () => {
    const db = kidB();
    await assertSucceeds(getDoc(refs.kid(db, KID_B)));
    await assertSucceeds(getDoc(refs.ngo(db, NGO)));
    await assertSucceeds(getDocs(queries.kidMeets(db, NGO, '15-16')));
    await assertSucceeds(getDocs(queries.kidTalkRequests(db, NGO, KID_B)));
    await assertSucceeds(getDocs(queries.kidChats(db, NGO, KID_B)));
    await assertSucceeds(getDocs(queries.chatMessages(kidA(), CHAT_A)));
  });
  test("kid home queries can't be pointed at someone else", async () => {
    const db = kidB();
    await assertFails(getDocs(queries.kidMeets(db, NGO, '12-14')));
    await assertFails(getDocs(queries.kidTalkRequests(db, NGO, KID_A)));
    await assertFails(getDocs(queries.kidChats(db, NGO, KID_A)));
    await assertFails(getDocs(queries.chatMessages(db, CHAT_A)));
    await assertFails(getDocs(queries.kidChats(kidX(), NGO, KID_X)));
  });
  test('unconsented kid: every kid-home query fails', async () => {
    const db = kidNew();
    await assertFails(getDoc(refs.kid(db, KID_NEW)));
    await assertFails(getDoc(refs.ngo(db, NGO)));
    await assertFails(getDocs(queries.kidMeets(db, NGO, '17-18')));
    await assertFails(getDocs(queries.kidTalkRequests(db, NGO, KID_NEW)));
    await assertFails(getDocs(queries.kidChats(db, NGO, KID_NEW)));
  });
  test('counsellor home: profile, queue, my kids, my chats, NGO meets, raise-hands of meets I host', async () => {
    const db = ravi();
    await assertSucceeds(getDoc(refs.counsellor(db, RAVI)));
    await assertSucceeds(getDocs(queries.talkQueue(db, NGO)));
    await assertSucceeds(getDocs(queries.counsellorKids(db, NGO, RAVI)));
    await assertSucceeds(getDocs(queries.counsellorChats(db, NGO, RAVI)));
    await assertSucceeds(getDocs(queries.ngoMeets(db, NGO)));
    await assertSucceeds(getDocs(queries.raiseHands(db, MEET_15)));
    await assertSucceeds(getDocs(queries.chatMessages(db, CHAT_A)));
  });
  test("counsellor home queries can't reach another counsellor's or NGO's data", async () => {
    await assertFails(getDocs(queries.counsellorKids(maya(), NGO, RAVI)));
    await assertFails(getDocs(queries.counsellorChats(maya(), NGO, RAVI)));
    await assertFails(getDocs(queries.raiseHands(maya(), MEET_15)));
    await assertFails(getDocs(queries.talkQueue(cnslX(), NGO)));
    await assertFails(getDocs(queries.ngoMeets(cnslX(), NGO)));
  });
  test('safeguarding lead home works with the same queries', async () => {
    const db = maya();
    await assertSucceeds(getDocs(queries.talkQueue(db, NGO)));
    await assertSucceeds(getDocs(queries.counsellorKids(db, NGO, MAYA)));
    await assertSucceeds(getDocs(queries.counsellorChats(db, NGO, MAYA)));
    await assertSucceeds(getDocs(queries.ngoMeets(db, NGO)));
    await assertSucceeds(getDocs(queries.raiseHands(db, MEET_12)));
  });
  test('NGO admin home: NGO, staff, invite codes, meets, consents, audit log', async () => {
    const db = ngoAdmin();
    await assertSucceeds(getDoc(refs.ngo(db, NGO)));
    await assertSucceeds(getDocs(queries.ngoCounsellors(db, NGO)));
    await assertSucceeds(getDocs(queries.ngoInviteCodes(db, NGO)));
    await assertSucceeds(getDocs(queries.ngoMeets(db, NGO)));
    await assertSucceeds(getDocs(queries.ngoConsents(db, NGO)));
    await assertSucceeds(getDocs(queries.ngoAuditLog(db, NGO)));
  });
  test("NGO admin can't use these queries on another NGO, or reach kids and chats", async () => {
    const db = adminX();
    for (const q of [queries.ngoCounsellors, queries.ngoInviteCodes, queries.ngoMeets, queries.ngoConsents, queries.ngoAuditLog]) {
      await assertFails(getDocs(q(db, NGO)));
    }
    await assertFails(getDocs(queries.counsellorKids(ngoAdmin(), NGO, RAVI)));
    await assertFails(getDocs(queries.chatMessages(ngoAdmin(), CHAT_A)));
  });
  test("counsellors and kids can't run the admin-only queries", async () => {
    await assertFails(getDocs(queries.ngoInviteCodes(ravi(), NGO)));
    await assertFails(getDocs(queries.ngoConsents(ravi(), NGO)));
    await assertFails(getDocs(queries.ngoAuditLog(ravi(), NGO)));
    await assertFails(getDocs(queries.ngoCounsellors(kidA(), NGO)));
  });
});

// Step 7.5: a counsellor who joined but isn't approved has { ngoId, pendingRole } and no role.
describe('pending (unapproved) counsellor sees an empty dashboard', () => {
  const pending = () => as('neha', buildPendingStaffClaims({ ngoId: NGO }));
  beforeEach(async () => {
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'counsellors', 'neha'), { name: 'Neha', email: 'n@a.test', ngoId: NGO, role: 'counsellor', approved: false, onDuty: false });
      // even if a kid were (wrongly) assigned, a pending counsellor must not see them
      await setDoc(doc(ctx.firestore(), 'kids', 'kidP'), { username: 'tc-p', ngoId: NGO, centreId: 'c1', ageBand: '15-16', consented: true, assignedCounsellorId: 'neha' });
    });
  });
  test('reads their own profile (to show "waiting for approval")', async () => {
    await assertSucceeds(getDoc(refs.counsellor(pending(), 'neha')));
  });
  test('every dashboard query fails', async () => {
    const db = pending();
    await assertFails(getDocs(queries.talkQueue(db, NGO)));
    await assertFails(getDocs(queries.counsellorKids(db, NGO, 'neha')));
    await assertFails(getDoc(doc(db, 'kids', 'kidP')));
    await assertFails(getDocs(queries.counsellorChats(db, NGO, 'neha')));
    await assertFails(getDocs(queries.ngoMeets(db, NGO)));
    await assertFails(getDocs(queries.ngoCounsellors(db, NGO)));
    await assertFails(getDoc(refs.ngo(db, NGO)));
  });
  test("can't switch themselves on duty or approve themselves", async () => {
    await assertFails(updateDoc(doc(pending(), 'counsellors', 'neha'), { onDuty: true }));
    await assertFails(updateDoc(doc(pending(), 'counsellors', 'neha'), { approved: true }));
  });
});
