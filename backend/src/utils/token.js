// 会话令牌：明文只下发给客户端，数据库只存 SHA-256 摘要
const crypto = require('crypto');

function createToken() {
  return crypto.randomBytes(32).toString('hex');
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

module.exports = { createToken, hashToken };
