// Firestore reads for the NGO screens (step 6.5). One-time reads; live updates come with chat
// (8.2). All writes that matter (claims, consents, chats, meets, concerns) go through the server.
import { getDoc, getDocs } from 'firebase/firestore';
import { db } from '../config/firebase';
import { refs, queries } from './queries';

const one = async (ref) => {
  const snap = await getDoc(ref);
  return snap.exists() ? { id: snap.id, ...snap.data() } : null;
};
const many = async (q) => (await getDocs(q)).docs.map((d) => ({ id: d.id, ...d.data() }));

export const toDate = (v) => (v?.toDate ? v.toDate() : v ? new Date(v) : null);
const byDate = (field, dir = 1) => (a, b) => dir * ((toDate(a[field])?.getTime() || 0) - (toDate(b[field])?.getTime() || 0));

export const getNgo = (ngoId) => one(refs.ngo(db, ngoId));
export const getKidProfile = (uid) => one(refs.kid(db, uid));
export const getCounsellorProfile = (uid) => one(refs.counsellor(db, uid));

export const listKidMeets = async (ngoId, ageBand) => (await many(queries.kidMeets(db, ngoId, ageBand))).sort(byDate('startAt'));
export const listKidTalkRequests = async (ngoId, uid) => (await many(queries.kidTalkRequests(db, ngoId, uid))).sort(byDate('createdAt', -1));
export const listKidChats = async (ngoId, uid) => (await many(queries.kidChats(db, ngoId, uid))).sort(byDate('lastAt', -1));

export const listCounsellorKids = async (ngoId, uid) => (await many(queries.counsellorKids(db, ngoId, uid))).sort((a, b) => String(a.username).localeCompare(String(b.username)));
export const listTalkQueue = async (ngoId) => (await many(queries.talkQueue(db, ngoId))).sort(byDate('createdAt'));
export const listCounsellorChats = async (ngoId, uid) => (await many(queries.counsellorChats(db, ngoId, uid))).sort(byDate('lastAt', -1));
export const listNgoMeets = async (ngoId) => (await many(queries.ngoMeets(db, ngoId))).sort(byDate('startAt'));
export const listRaiseHands = async (meetId) => (await many(queries.raiseHands(db, meetId))).sort(byDate('at', -1));

export const listChatMessages = (chatId) => many(queries.chatMessages(db, chatId));

export const listNgoCounsellors = async (ngoId) => (await many(queries.ngoCounsellors(db, ngoId))).sort((a, b) => String(a.name).localeCompare(String(b.name)));
export const listNgoInviteCodes = (ngoId) => many(queries.ngoInviteCodes(db, ngoId));
export const listNgoConsents = (ngoId) => many(queries.ngoConsents(db, ngoId));
export const listNgoAuditLog = async (ngoId) => (await many(queries.ngoAuditLog(db, ngoId))).sort(byDate('at', -1));
