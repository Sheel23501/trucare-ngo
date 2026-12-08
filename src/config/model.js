// TruCare NGO data model (step 6.3) — single source of truth for collection names, roles and
// age bands, shared by the frontend and the server/seed. No AI, no emotion anywhere.
//
// Collections (Firestore):
//   ngos/{ngoId}                         NGO org + its centres (array)
//   inviteCodes/{codeKey}                join codes (kid) and counsellor invites
//   kids/{uid}                           kid profile (username, age band, consent, assignment)
//   kids/{uid}/private/pin               PIN hash + lockout — SERVER-ONLY (step 6.4)
//   consents/{consentId}                 guardian consent records — SERVER-WRITE ONLY
//   counsellors/{uid}                    counsellor / safeguarding-lead profile
//   talkRequests/{id}                    "I want to talk" queue
//   chats/{chatId}/messages/{id}         1:1 kid↔counsellor chat
//   meets/{meetId}                       group meets  (+ raiseHands subcollection)
//   meets/{meetId}/raiseHands/{id}       private raise-hand, host-only
//   meets/{meetId}/attendance/{uid}      who joined and for how long
//   concerns/{id}                        safeguarding concerns — SERVER-WRITE ONLY
//   auditLog/{id}                        views of a kid's chat/concern — SERVER-WRITE ONLY

export const COLLECTIONS = Object.freeze({
  ngos: 'ngos',
  inviteCodes: 'inviteCodes',
  kids: 'kids',
  consents: 'consents',
  counsellors: 'counsellors',
  talkRequests: 'talkRequests',
  chats: 'chats',
  meets: 'meets',
  concerns: 'concerns',
  auditLog: 'auditLog',
});

// Subcollections
export const SUBCOLLECTIONS = Object.freeze({
  messages: 'messages',     // chats/{id}/messages
  raiseHands: 'raiseHands',  // meets/{id}/raiseHands
  attendance: 'attendance',  // meets/{id}/attendance
  private: 'private',        // kids/{uid}/private/pin — server-only
});

// Auth custom-claim roles (set server-side only, server/claims.js + server/roles.js, step 6.4).
export const ROLES = Object.freeze(['kid', 'counsellor', 'safeguarding_lead', 'ngo_admin']);
export const COUNSELLOR_ROLES = Object.freeze(['counsellor', 'safeguarding_lead']);

// Meets and kids are grouped by age band (ages 12–18). A kid only sees their own band's meets.
export const AGE_BANDS = Object.freeze(['12-14', '15-16', '17-18']);
export const ageBandFor = (age) => {
  const a = Number(age);
  if (a >= 12 && a <= 14) return '12-14';
  if (a >= 15 && a <= 16) return '15-16';
  if (a >= 17 && a <= 18) return '17-18';
  return null; // outside 12–18 is not eligible
};

export const RISK_LEVELS = Object.freeze(['low', 'medium', 'high']);
export const TALK_REQUEST_STATUS = Object.freeze(['open', 'claimed', 'closed']);
export const MEET_MODES = Object.freeze(['text', 'audio', 'video']);
