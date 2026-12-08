// Server-written audit log (auditLog/{id}). Clients can never write it (firestore.rules); NGO
// admins and safeguarding leads read their own NGO's entries. Step 7.5 logs approvals and PIN
// resets; Phase 9 adds views of kids' chats and concerns.
import { adminDb } from './firebaseAdmin.js';
import { COLLECTIONS } from '../src/config/model.js';

/** Add an entry; pass `tx` to write it inside a transaction. */
export const writeAudit = (entry, tx = null) => {
  const ref = adminDb().collection(COLLECTIONS.auditLog).doc();
  const data = {
    ngoId: entry.ngoId,
    actorId: entry.actorId,
    actorRole: entry.actorRole,
    action: entry.action,
    targetType: entry.targetType,
    targetId: entry.targetId,
    ...(entry.kidId ? { kidId: entry.kidId } : {}),
    at: new Date(),
  };
  return tx ? tx.create(ref, data) : ref.create(data);
};
