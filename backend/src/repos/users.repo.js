const { getDb } = require('../db/database');
const { rowToCamel, rowsToCamel } = require('../utils/sql');

function findByUsername(username) {
  const row = getDb().prepare('SELECT * FROM users WHERE username = ?').get(username);
  return rowToCamel(row);
}

function findById(id) {
  const row = getDb().prepare('SELECT * FROM users WHERE id = ?').get(id);
  return rowToCamel(row);
}

function create({ username, displayName, role, accountStatus = 'ACTIVE', passwordHash, passwordSalt, createdAt, updatedAt }) {
  const result = getDb()
    .prepare(
      `INSERT INTO users (username, display_name, role, account_status, password_hash, password_salt, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(username, displayName, role, accountStatus, passwordHash, passwordSalt, createdAt, updatedAt);
  return Number(result.lastInsertRowid);
}

function updateAccountStatus(id, accountStatus, updatedAt) {
  getDb()
    .prepare('UPDATE users SET account_status = ?, updated_at = ? WHERE id = ?')
    .run(accountStatus, updatedAt, id);
}

function list({ keyword = '', offset = 0, limit = 20 } = {}) {
  const db = getDb();
  const like = `%${keyword}%`;
  const rows = db
    .prepare(
      `SELECT id, username, display_name, role, account_status, created_at
       FROM users
       WHERE username LIKE ? OR display_name LIKE ?
       ORDER BY id ASC LIMIT ? OFFSET ?`
    )
    .all(like, like, limit, offset);
  const total = db
    .prepare('SELECT COUNT(*) AS c FROM users WHERE username LIKE ? OR display_name LIKE ?')
    .get(like, like).c;
  return { list: rowsToCamel(rows), total };
}

function listAdminIds() {
  return getDb()
    .prepare("SELECT id FROM users WHERE role = 'ADMIN' AND account_status = 'ACTIVE'")
    .all()
    .map((row) => row.id);
}

module.exports = { findByUsername, findById, create, updateAccountStatus, list, listAdminIds };
