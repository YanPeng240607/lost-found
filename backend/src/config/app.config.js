// 暂定值，非需求裁定。前后端共用的边界值只在 shared/limits.json 中维护。
const path = require('node:path');
const limits = require('../../../shared/limits.json');
const root = path.resolve(__dirname, '../..');

module.exports = {
  ...limits,
  port: Number(process.env.PORT || 3000),
  host: process.env.HOST || '127.0.0.1',
  apiPrefix: '/api/v1',
  // 与早期原型的 lostfound.db 分开，首次启动不迁移、不覆盖旧库。
  dbFile: path.resolve(process.env.LOSTFOUND_DB || path.join(root, 'data/lostfound-v1.db')),
  schemaDir: path.resolve(root, '../database/schema'),
  publicDir: path.join(root, 'public'),
  frontendDir: path.resolve(root, '../frontend/dist'),
  duplicateSubmitWindowSeconds: 30,
  reminderIntervalMs: 60_000,
  itemCategoryMax: 30,
  maxIdempotencyKeyLength: 128
};
