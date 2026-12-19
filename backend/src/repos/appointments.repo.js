const { one, all, writer } = require('../utils/sql');

const { insert, update } = writer('appointments', `itemId claimId proposerId startAt endAt place note
  appointmentStatus replacesAppointmentId cancelReason respondedAt remindedAt preRemindedAt createdAt updatedAt`);
const query = `SELECT a.*,i.title AS item_title,i.publisher_id,c.user_id AS applicant_id,h.id AS handover_id
  FROM appointments a JOIN items i ON i.id=a.item_id JOIN claims c ON c.id=a.claim_id
  LEFT JOIN handovers h ON h.appointment_id=a.id AND h.voided_at IS NULL`;

const findById = (id) => one(query + ' WHERE a.id=?', id);
const findPending = (id) => one(query + " WHERE a.item_id=? AND a.appointment_status='PENDING_REPLY'", id);
const findConfirmed = (id) => one(query + " WHERE a.item_id=? AND a.appointment_status='CONFIRMED'", id);
function listByItem(itemId, applicantId) {
  const filter = applicantId ? ' AND c.user_id=?' : '';
  return all(query + ' WHERE a.item_id=?' + filter + ' ORDER BY a.created_at DESC,a.id DESC',
    itemId, ...(applicantId ? [applicantId] : []));
}

function due(now, cutoff) {
  return all(query + ` WHERE i.item_status IN ('CLAIMING','PENDING_HANDOVER') AND
    ((a.appointment_status='PENDING_REPLY' AND (a.created_at<=? OR a.end_at<=?)) OR
     (a.appointment_status='CONFIRMED' AND a.end_at<=? AND a.reminded_at IS NULL))`,
    cutoff, now, now);
}

function dueForPreReminder(now, windowEnd) {
  return all(query + ` WHERE i.item_status='PENDING_HANDOVER' AND c.claim_status='SELECTED'
    AND a.appointment_status='CONFIRMED' AND a.pre_reminded_at IS NULL
    AND a.start_at>? AND a.start_at<=? AND h.disputed_at IS NULL`, now, windowEnd);
}

module.exports = { insert, update, findById, findPending, findConfirmed, listByItem, due, dueForPreReminder };
