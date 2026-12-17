const { one, all, writer } = require('../utils/sql');

const { insert, update } = writer('claims', `itemId userId lostDate lostPlace description claimStatus
  supplementReason rejectReason appealedAt appealReason endReason completedAt createdAt updatedAt`);
const query = `SELECT c.*,u.display_name AS applicant_name FROM claims c JOIN users u ON c.user_id=u.id`;
const findById = (id) => one(query + ' WHERE c.id=?', id);
const findByItemAndUser = (itemId, userId) => one(query + ' WHERE c.item_id=? AND c.user_id=?', itemId, userId);
const findSelectedByItem = (itemId) => one(query + " WHERE c.item_id=? AND c.claim_status='SELECTED'", itemId);
const listByItem = (itemId) => all(query + ' WHERE c.item_id=? ORDER BY c.created_at DESC,c.id DESC', itemId);

function list({ userId, status }, { offset, limit }) {
  const where = userId ? 'WHERE c.user_id=?' : status ? 'WHERE c.claim_status=?' : '';
  const args = userId ? [userId] : status ? [status] : [];
  const list = all(`SELECT c.*,i.title AS item_title, i.item_status, u.display_name AS applicant_name,
    (SELECT path FROM item_images m WHERE m.item_id=c.item_id AND m.position=0) AS item_cover_image_url
    FROM claims c JOIN items i ON i.id=c.item_id JOIN users u ON u.id=c.user_id ${where}
    ORDER BY c.created_at DESC,c.id DESC LIMIT ? OFFSET ?`, ...args, limit, offset);
  return { list, total: one(`SELECT COUNT(*) AS n FROM claims c ${where}`, ...args).n };
}

module.exports = { insert, update, findById, findByItemAndUser, findSelectedByItem, listByItem, list };
