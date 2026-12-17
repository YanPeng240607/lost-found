// SQLite 连接与事务。使用 Node 内置 node:sqlite（Node >= 22.13），无需额外数据库服务。
const fs = require('fs');
const path = require('path');
const { DatabaseSync } = require('node:sqlite');
const config = require('../config/app.config');

let db = null;
let transactionDepth = 0;

function getDb() {
  if (db) {
    return db;
  }
  fs.mkdirSync(path.dirname(config.dbFile), { recursive: true });
  const connection = new DatabaseSync(config.dbFile);
  try {
    // 在读取 WAL 文件头之前就设置等待时间，避免两个服务同时启动时互相抢锁。
    connection.exec('PRAGMA busy_timeout = 5000; PRAGMA foreign_keys = ON; PRAGMA recursive_triggers = ON;');
    connection.exec('PRAGMA journal_mode = WAL;');
    db = connection;
  } catch (error) {
    connection.close();
    throw error;
  }
  return db;
}

// 事务：BEGIN IMMEDIATE 提前拿写锁，避免并发下出现两条 SELECTED 之类的竞态
function transaction(fn) {
  const database = getDb();
  if (transactionDepth > 0) {
    return fn();
  }
  database.exec('BEGIN IMMEDIATE');
  transactionDepth += 1;
  try {
    const result = fn();
    database.exec('COMMIT');
    return result;
  } catch (error) {
    try {
      database.exec('ROLLBACK');
    } catch (rollbackError) {
      // 回滚失败只记录，不覆盖原始错误
      console.error('事务回滚失败：', rollbackError.message);
    }
    throw error;
  } finally {
    transactionDepth -= 1;
  }
}

function closeDb() {
  if (db) {
    db.close();
    db = null;
  }
}

module.exports = { getDb, transaction, closeDb };
