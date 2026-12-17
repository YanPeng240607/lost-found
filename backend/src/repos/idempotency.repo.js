const { one, writer } = require('../utils/sql');

const { insert } = writer('idempotency_keys', `userId keyHash requestHash handoverId responseCode
  responseMessage responseData createdAt`);
const find = (userId, keyHash) => one('SELECT * FROM idempotency_keys WHERE user_id=? AND key_hash=?', userId, keyHash);
function needsExistingKey() {
  return Boolean(one(`SELECT EXISTS(SELECT 1 FROM handovers WHERE code_nonce IS NOT NULL)
    OR EXISTS(SELECT 1 FROM idempotency_keys) AS required`).required);
}
module.exports = { insert, find, needsExistingKey };
