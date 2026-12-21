const { all, one, run, writer } = require('../utils/sql');

const { insert, update } = writer('lost_reports', 'userId category locationCode keywords lostDate status createdAt updatedAt');
const findById = (id) => one('SELECT * FROM lost_reports WHERE id=?', id);
const countActive = (userId) => one("SELECT count(*) AS n FROM lost_reports WHERE user_id=? AND status='ACTIVE'", userId).n;

function listByUser(userId, status, { limit, offset }) {
  const where = status ? 'user_id=? AND status=?' : 'user_id=?';
  const args = status ? [userId, status] : [userId];
  const list = all(`SELECT * FROM lost_reports WHERE ${where} ORDER BY updated_at DESC, id DESC LIMIT ? OFFSET ?`,
    ...args, limit, offset);
  return { list, total: one(`SELECT count(*) AS n FROM lost_reports WHERE ${where}`, ...args).n };
}

function matchCandidates(publisherId) {
  return all(`SELECT r.* FROM lost_reports r JOIN users u ON u.id=r.user_id
    WHERE r.status='ACTIVE' AND u.account_status='ACTIVE' AND u.role='STUDENT' AND r.user_id<>?
    ORDER BY r.id`, publisherId);
}

function recordMatch(reportId, itemId, createdAt) {
  return run(`INSERT INTO match_notifications(lost_report_id,item_id,created_at)
    VALUES(?,?,?) ON CONFLICT(lost_report_id,item_id) DO NOTHING`, reportId, itemId, createdAt).changes > 0;
}

module.exports = { insert, update, findById, countActive, listByUser, matchCandidates, recordMatch };
