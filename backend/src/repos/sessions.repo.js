const { getDb } = require('../db/database');
const { rowToCamel } = require('../utils/sql');
const { nowIso } = require('../utils/time');

function create({ userId, tokenHash, expiresAt, createdAt }) {
  getDb()
    .prepare('INSERT INTO sessions (user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?)')
    .run(userId, tokenHash, expiresAt, createdAt);
}

function findUserByTokenHash(tokenHash) {
  const row = getDb()
    .prepare(
      `SELECT u.id, u.username, u.display_name, u.role, u.account_status, s.expires_at
       FROM sessions s
       JOIN users u ON u.id = s.user_id
       WHERE s.token_hash = ? AND s.expires_at > ?`
    )
    .get(tokenHash, nowIso());
  return rowToCamel(row);
}

function deleteByTokenHash(tokenHash) {
  getDb().prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
}

function purgeExpired() {
  getDb().prepare('DELETE FROM sessions WHERE expires_at <= ?').run(nowIso());
}

function revokeUser(userId) {
  getDb().prepare('DELETE FROM sessions WHERE user_id = ?').run(userId);
}

module.exports = { revokeUser, create, findUserByTokenHash, deleteByTokenHash, purgeExpired };
