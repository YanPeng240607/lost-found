const { getDb } = require('../db/database');
const { rowsToCamel } = require('../utils/sql');

function insert({ entityType, entityId, action, fromStatus, toStatus, operatorId, reason, detail, createdAt }) {
  getDb()
    .prepare(
      `INSERT INTO operation_logs
         (entity_type, entity_id, action, from_status, to_status, operator_id, reason, detail, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      entityType,
      entityId,
      action,
      fromStatus || null,
      toStatus || null,
      operatorId || null,
      reason || null,
      detail || null,
      createdAt
    );
}

function listByEntity(entityType, entityId) {
  return rowsToCamel(
    getDb()
      .prepare(
        `SELECT l.*, u.display_name AS operator_name
         FROM operation_logs l LEFT JOIN users u ON u.id = l.operator_id
         WHERE l.entity_type = ? AND l.entity_id = ? ORDER BY l.id ASC`
      )
      .all(entityType, entityId)
  );
}

// 物品详情页的操作记录：物品本身 + 该物品下申请/预约/交接的记录
function listForItem(itemId) {
  return rowsToCamel(
    getDb()
      .prepare(
        `SELECT l.*, u.display_name AS operator_name
         FROM operation_logs l LEFT JOIN users u ON u.id = l.operator_id
         WHERE (l.entity_type = 'ITEM' AND l.entity_id = ?)
            OR (l.entity_type = 'CLAIM' AND l.entity_id IN (SELECT id FROM claims WHERE item_id = ?))
            OR (l.entity_type = 'APPOINTMENT' AND l.entity_id IN (SELECT id FROM appointments WHERE item_id = ?))
            OR (l.entity_type = 'HANDOVER' AND l.entity_id IN (SELECT id FROM handovers WHERE item_id = ?))
            OR (l.entity_type = 'REPORT' AND l.entity_id IN (SELECT id FROM reports WHERE item_id = ?))
         ORDER BY l.id ASC`
      )
      .all(itemId, itemId, itemId, itemId, itemId)
  );
}

// 管理员操作记录总览：可按实体过滤，只读
function listAll({ entityType = '', entityId = 0, offset = 0, limit = 20 } = {}) {
  const db = getDb();
  const where = [];
  const params = [];
  if (entityType) {
    where.push('l.entity_type = ?');
    params.push(entityType);
  }
  if (entityId) {
    where.push('l.entity_id = ?');
    params.push(entityId);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  const rows = db
    .prepare(
      `SELECT l.*, u.display_name AS operator_name
       FROM operation_logs l LEFT JOIN users u ON u.id = l.operator_id
       ${whereSql}
       ORDER BY l.id DESC LIMIT ? OFFSET ?`
    )
    .all(...params, limit, offset);
  const total = db
    .prepare(`SELECT COUNT(*) AS c FROM operation_logs l ${whereSql}`)
    .get(...params).c;
  return { list: rowsToCamel(rows), total };
}

function countAll() {
  return getDb().prepare('SELECT COUNT(*) AS c FROM operation_logs').get().c;
}

module.exports = { insert, listByEntity, listForItem, listAll, countAll };
