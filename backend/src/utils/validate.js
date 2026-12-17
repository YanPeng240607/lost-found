const { AppError } = require('./app-error');
const { ERROR_CODE } = require('../constants/error-code');
const { isDateString, todayLocalDate } = require('./time');

function ensure(condition, code, message) {
  if (!condition) throw new AppError(code, message);
}

const valid = (condition, message) => ensure(condition, ERROR_CODE.INVALID_PARAM, message);
const allowed = (condition, message) => ensure(condition, ERROR_CODE.INVALID_STATE, message);
const owner = (condition, message) => ensure(condition, ERROR_CODE.NOT_OWNER, message);
const found = (resource, message) => ensure(resource, ERROR_CODE.NOT_FOUND, message);

function idOf(value) {
  valid((typeof value === 'number' || typeof value === 'string') &&
    /^[1-9]\d*$/.test(value) && Number.isSafeInteger(Number(value)), '请提供有效的记录编号');
  return Number(value);
}

function text(value, name, max, required = true) {
  if (!required && value == null) return '';
  valid(typeof value === 'string', `请填写${name}`);
  const result = value.trim();
  valid(!required || result.length > 0, `请填写${name}`);
  valid([...result].length <= max && !result.includes('\0'), `${name}不能超过 ${max} 字或含无效字符`);
  return result;
}

function pastDate(value, name) {
  valid(isDateString(value) && value <= todayLocalDate(), `${name}应为有效日期，且不能晚于今天`);
  return value;
}

function reason(value, name, limit) {
  const result = text(value, name, limit);
  valid(!['不符合要求', '操作失败'].includes(result), `请填写具体的${name}`);
  return result;
}

module.exports = { ensure, valid, allowed, owner, found, idOf, text, pastDate, reason };
