const { getDb } = require('../db/database');
const { rowToCamel, rowsToCamel } = require('../utils/sql');

function insert({ userId, itemId, appointmentId, notifyType, content, createdAt }) {
  getDb()
    .prepare(`INSERT INTO notifications (user_id, item_id, appointment_id, notify_type, content, created_at)
      VALUES (?, ?, ?, ?, ?, ?)`)
    .run(userId, itemId || null, appointmentId ?? null, notifyType, content, createdAt);
}

function listByUser({ userId, unreadOnly = false, offset = 0, limit = 20 }) {
  const db = getDb();
  const where = unreadOnly ? 'user_id = ? AND is_read = 0' : 'user_id = ?';
  const rows = db
    .prepare(
      `SELECT notifications.*, (SELECT title FROM items WHERE id=notifications.item_id) AS item_title
        FROM notifications WHERE ${where} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`
    )
    .all(userId, limit, offset);
  const total = db.prepare(`SELECT COUNT(*) AS c FROM notifications WHERE ${where}`).get(userId).c;
  const unreadCount = db
    .prepare('SELECT COUNT(*) AS c FROM notifications WHERE user_id = ? AND is_read = 0')
    .get(userId).c;
  return { list: rowsToCamel(rows), total, unreadCount };
}

function markRead(id, userId) {
  const result = getDb()
    .prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?')
    .run(id, userId);
  return Number(result.changes);
}

function markAllRead(userId) {
  const result = getDb().prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ? AND is_read = 0').run(userId);
  return Number(result.changes);
}

function findById(id) {
  return rowToCamel(getDb().prepare('SELECT * FROM notifications WHERE id = ?').get(id));
}

module.exports = { insert, listByUser, markRead, markAllRead, findById };
