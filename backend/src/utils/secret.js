const crypto = require('node:crypto');
const fs = require('node:fs');
const { needsExistingKey } = require('../repos/idempotency.repo');
const { dbFile, HANDOVER_CODE_LENGTH } = require('../config/app.config');

// 密钥和数据库分开，重启后仍能重显未过期的码。测试库的密钥随临时目录清理。
let key;
const file = dbFile + '.key';

// 数据库有在用码或幂等历史时，密钥缺失必须明确报错，不能用新密钥改写旧请求的语义。
function ensureKeyAvailable() {
  if (fs.existsSync(file)) {
    if (fs.statSync(file).size !== 32) throw new Error('交接密钥格式不正确，请恢复数据库配套的 .key 文件。');
    return;
  }
  if (needsExistingKey()) throw new Error('数据库对应的交接密钥缺失，请恢复同一备份的 .key 文件。');
}

function secretKey() {
  if (!key) {
    ensureKeyAvailable();
    try {
      fs.writeFileSync(file, crypto.randomBytes(32), { flag: 'wx', mode: 0o600 });
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
    key = fs.readFileSync(file);
    if (key.length !== 32) throw new Error('交接密钥格式不正确，请检查数据库对应的密钥文件');
  }
  return key;
}

function digest(...values) {
  return crypto.createHmac('sha256', secretKey()).update(JSON.stringify(values)).digest('hex');
}

function codeOf(id, nonce) {
  const value = parseInt(digest('handover', id, nonce).slice(0, 12), 16);
  return String(value % (10 ** HANDOVER_CODE_LENGTH)).padStart(HANDOVER_CODE_LENGTH, '0');
}

module.exports = { digest, codeOf, ensureKeyAvailable };
