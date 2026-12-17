const { getDb } = require('../db/database');

const toCamel = (name) => name.replace(/_([a-z])/g, (_, letter) => letter.toUpperCase());
const toColumn = (name) => name.replace(/[A-Z]/g, (letter) => '_' + letter.toLowerCase());

function rowToCamel(row) {
  if (!row) return null;
  return Object.fromEntries(Object.entries(row).map(([key, value]) => [toCamel(key), value]));
}
const rowsToCamel = (rows) => rows.map(rowToCamel);
const one = (sql, ...args) => rowToCamel(getDb().prepare(sql).get(...args));
const all = (sql, ...args) => rowsToCamel(getDb().prepare(sql).all(...args));
const run = (sql, ...args) => getDb().prepare(sql).run(...args);

// 表和列只来自仓库模块的固定清单。所有数据值都绑定到参数，不把请求体当 SQL 字段。
function writer(table, fields) {
  const allowed = new Set(fields.split(/\s+/));
  function columns(values) {
    return Object.keys(values).map((key) => {
      if (!allowed.has(key)) throw new Error(`无效列 ${table}.${key}`);
      return toColumn(key);
    });
  }
  function insert(values) {
    const keys = columns(values);
    const params = keys.map(() => '?');
    return Number(run(`INSERT INTO ${table} (${keys}) VALUES (${params})`,
      ...Object.values(values)).lastInsertRowid);
  }
  function update(id, values) {
    const assignments = columns(values).map((name) => name + ' = ?');
    return run(`UPDATE ${table} SET ${assignments} WHERE id = ?`, ...Object.values(values), id).changes;
  }
  return { insert, update };
}

module.exports = { rowToCamel, rowsToCamel, one, all, run, writer };
