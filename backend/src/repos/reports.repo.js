const { one, all, writer } = require('../utils/sql');
const { insert, update } = writer('reports', `reporterId itemId claimId handoverId reportType abnormalReason
  description handledBy handledAt handleAction handleReason restrictedUserId createdAt updatedAt`);
const { insert: addStatement } = writer('report_statements', 'reportId authorId content createdAt');
const query = `SELECT r.*,u.display_name AS reporter_name, peer.id AS peer_id, peer.display_name AS peer_name,
    s.content AS statement, s.created_at AS statement_at
  FROM reports r JOIN users u ON u.id=r.reporter_id JOIN items i ON i.id=r.item_id
  LEFT JOIN claims c ON c.id=r.claim_id LEFT JOIN users peer ON peer.id=
    CASE WHEN i.publisher_id=r.reporter_id THEN c.user_id ELSE i.publisher_id END
  LEFT JOIN report_statements s ON s.report_id=r.id`;
const findById = (id) => one(query + ' WHERE r.id=?', id);
const findAppeal = (id) => one(query + " WHERE r.claim_id=? AND r.report_type='CLAIM_APPEAL'", id);
const listByItem = (id) => all(query + ' WHERE r.item_id=? ORDER BY r.id DESC', id);
const hasOpenReports = (id) => Boolean(one('SELECT 1 FROM reports WHERE item_id=? AND handled_at IS NULL', id));
const openAbnormal = (id) => one(query + ` WHERE r.handover_id=?
  AND r.report_type='HANDOVER_ABNORMAL' AND r.handled_at IS NULL`, id);
const hasOpenAbnormal = (id) => Boolean(openAbnormal(id));
const hasDuplicate = (userId, itemId, type) => Boolean(one(`SELECT 1 FROM reports WHERE reporter_id=?
  AND item_id=? AND report_type=? AND handled_at IS NULL`, userId, itemId, type));

function list(handled, { offset, limit }) {
  const where = handled == null ? '' : ' WHERE r.handled_at IS ' + (handled ? 'NOT NULL' : 'NULL');
  return {
    list: all(query + where + ' ORDER BY r.handled_at IS NOT NULL,r.created_at DESC,r.id DESC LIMIT ? OFFSET ?', limit, offset),
    total: one('SELECT COUNT(*) AS n FROM reports r' + where).n
  };
}
module.exports = { insert, update, addStatement, openAbnormal, findById, findAppeal, listByItem, hasOpenReports, hasOpenAbnormal, hasDuplicate, list };
