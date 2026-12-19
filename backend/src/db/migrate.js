// 建表脚本执行器：按 database/schema/ 下的三位序号顺序执行
// 用法：
//   node src/db/migrate.js           # 幂等建表（已存在则跳过）
//   node src/db/migrate.js --reset   # 删除数据库文件后重建
const fs = require('fs');
const path = require('path');
const config = require('../config/app.config');
const { getDb, closeDb, transaction } = require('./database');

function resetDatabase() {
  closeDb();
  for (const suffix of ['', '-wal', '-shm']) {
    const file = `${config.dbFile}${suffix}`;
    if (fs.existsSync(file)) {
      fs.rmSync(file);
    }
  }
}

function applySchema() {
  const files = fs
    .readdirSync(config.schemaDir)
    .filter((name) => /^\d{3}_.+\.(sql|js)$/.test(name))
    .sort();
  const db = getDb();
  const existing = db.prepare("PRAGMA table_info('items')").all();
  if (existing.length && !existing.some((column) => column.name === 'title')) {
    throw new Error('此文件使用原型库结构。请保留原文件，使用默认的 lostfound-v1.db 或设置新的 LOSTFOUND_DB 路径。');
  }
  transaction(() => {
    for (const file of files) {
      const migration = path.join(config.schemaDir, file);
      if (file.endsWith('.sql')) {
        db.exec(fs.readFileSync(migration, 'utf8'));
      } else {
        require(migration)(db);
      }
    }
    if (db.prepare('PRAGMA user_version').get().user_version < 2) {
      db.exec('PRAGMA user_version = 2');
    }
  });
  return files;
}

function migrate({ reset = false } = {}) {
  if (reset) {
    resetDatabase();
  }
  return applySchema();
}

if (require.main === module) {
  const reset = process.argv.includes('--reset');
  migrate({ reset });
  console.log(`数据库已就绪：${config.dbFile}`);
  closeDb();
}

module.exports = { migrate, resetDatabase, applySchema };
