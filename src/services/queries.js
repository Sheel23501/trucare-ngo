// Every Firestore read the NGO screens make (step 6.5), built from a `db` so the rules tests
// (tests/rules.test.js) run exactly these queries. Rules are not filters: each query constrains
// to what the signed-in user may read (own NGO, own uid, own age band, own assignment).
import { collection, doc, query, where, orderBy, limit } from 'firebase/firestore';
import { COLLECTIONS as C, SUBCOLLECTIONS as S } from '../config/model.js';

export const refs = {
  ngo: (db, ngoId) => doc(db, C.ngos, ngoId),
  kid: (db, uid) => doc(db, C.kids, uid),
  counsellor: (db, uid) => doc(db, C.counsellors, uid),
};

export const queries = {
  // kid
  kidMeets: (db, ngoId, ageBand) => query(collection(db, C.meets), where('ngoId', '==', ngoId), where('ageBand', '==', ageBand)),
  kidTalkRequests: (db, ngoId, uid) => query(collection(db, C.talkRequests), where('ngoId', '==', ngoId), where('kidId', '==', uid)),
  kidChats: (db, ngoId, uid) => query(collection(db, C.chats), where('ngoId', '==', ngoId), where('kidId', '==', uid)),
  // counsellor / safeguarding lead
  counsellorKids: (db, ngoId, uid) => query(collection(db, C.kids), where('ngoId', '==', ngoId), where('assignedCounsellorId', '==', uid)),
  talkQueue: (db, ngoId) => query(collection(db, C.talkRequests), where('ngoId', '==', ngoId), where('status', '==', 'open')),
  counsellorChats: (db, ngoId, uid) => query(collection(db, C.chats), where('ngoId', '==', ngoId), where('counsellorId', '==', uid)),
  ngoMeets: (db, ngoId) => query(collection(db, C.meets), where('ngoId', '==', ngoId)),
  raiseHands: (db, meetId) => collection(db, C.meets, meetId, S.raiseHands),
  // either side of a chat
  chatMessages: (db, chatId, max = 50) => query(collection(db, C.chats, chatId, S.messages), orderBy('createdAt', 'asc'), limit(max)),
  // NGO admin
  ngoCounsellors: (db, ngoId) => query(collection(db, C.counsellors), where('ngoId', '==', ngoId)),
  ngoInviteCodes: (db, ngoId) => query(collection(db, C.inviteCodes), where('ngoId', '==', ngoId)),
  ngoConsents: (db, ngoId) => query(collection(db, C.consents), where('ngoId', '==', ngoId)),
  ngoAuditLog: (db, ngoId) => query(collection(db, C.auditLog), where('ngoId', '==', ngoId)),
};
