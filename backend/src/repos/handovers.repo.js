const { one, run, writer } = require('../utils/sql');
const { insert, update } = writer('handovers', `itemId claimId appointmentId codeNonce startedAt codeExpiresAt
  codeAttempts disputedAt voidedAt createdAt updatedAt`);
const query = `SELECT h.*, i.publisher_id,i.title AS item_title,i.item_status,c.user_id AS applicant_id,
  c.claim_status,a.place,a.start_at,a.end_at,a.appointment_status
  FROM handovers h JOIN items i ON i.id=h.item_id JOIN claims c ON c.id=h.claim_id
  JOIN appointments a ON a.id=h.appointment_id`;
const findById = (id) => one(query + ' WHERE h.id=?', id);
const findByItem = (id) => one(query + ' WHERE h.item_id=? AND h.voided_at IS NULL', id);

function markRedeemed(id, userId, now) {
  return run(`UPDATE handovers SET redeemed_at=?,redeemed_by=?,code_nonce=NULL,updated_at=?
    WHERE id=? AND redeemed_at IS NULL AND voided_at IS NULL AND disputed_at IS NULL`,
    now, userId, now, id).changes;
}
module.exports = { insert, update, findById, findByItem, markRedeemed };
