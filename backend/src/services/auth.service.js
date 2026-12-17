const config = require('../config/app.config');
const users = require('../repos/users.repo');
const sessions = require('../repos/sessions.repo');
const { transaction } = require('../db/database');
const { hashPassword, verifyPassword } = require('../utils/password');
const { createToken, hashToken } = require('../utils/token');
const { addHoursIso, nowIso, localTime } = require('../utils/time');
const { valid, ensure, text } = require('../utils/validate');
const { ERROR_CODE } = require('../constants/error-code');
const { ROLE } = require('../constants/status');

const studentNumber = new RegExp(`^[0-9]{${config.ACCOUNT_LENGTH}}$`);
function normalize(value) {
  return text(value, '学号或管理员账号', 32)
    .replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
}

function publicUser(user) {
  return {
    id: user.id, nickname: user.displayName, role: user.role,
    ...(user.role === ROLE.STUDENT ? { studentNo: user.username } : {})
  };
}

function issueSession(user) {
  ensure(user.accountStatus === 'ACTIVE', ERROR_CODE.FORBIDDEN_ROLE, '账号已被限制，请联系管理员');
  const token = createToken();
  const expiresAt = addHoursIso(config.SESSION_TTL_HOURS);
  sessions.purgeExpired();
  sessions.create({ userId: user.id, tokenHash: hashToken(token), expiresAt, createdAt: nowIso() });
  return { token, user: publicUser(user), expiresAt: localTime(expiresAt) };
}

function register(body) {
  valid(!Object.hasOwn(body, 'role'), '注册只支持学生账号，请勿指定角色');
  const username = normalize(body.account);
  valid(studentNumber.test(username), `学号须为 ${config.ACCOUNT_LENGTH} 位数字`);
  const displayName = text(body.nickname, '昵称', config.NICKNAME_MAX_LENGTH);
  valid([...displayName].length >= config.NICKNAME_MIN_LENGTH &&
    /^[\u4e00-\u9fa5A-Za-z0-9_-]+(?: [\u4e00-\u9fa5A-Za-z0-9_-]+)*$/.test(displayName) &&
    !/^\d+$/.test(displayName), '请使用非纯数字的中英文昵称，可含数字、短横线、下划线及单个空格');
  const { password } = body;
  valid(typeof password === 'string' && password.length >= config.PASSWORD_MIN_LENGTH &&
    password.length <= config.PASSWORD_MAX_LENGTH && /^[\x21-\x7e]+$/.test(password) &&
    /[a-z]/i.test(password) && /\d/.test(password) && password !== username,
    `密码须为 ${config.PASSWORD_MIN_LENGTH}～${config.PASSWORD_MAX_LENGTH} 位可见 ASCII 字符，且含字母和数字`);
  const { hash, salt } = hashPassword(password);
  return transaction(() => {
    ensure(!users.findByUsername(username), ERROR_CODE.ACCOUNT_TAKEN, '该学号已注册，请直接登录');
    const now = nowIso();
    const id = users.create({ username, displayName, role: ROLE.STUDENT,
      passwordHash: hash, passwordSalt: salt, createdAt: now, updatedAt: now });
    return issueSession(users.findById(id));
  });
}

function login({ account, password, expectedRole }) {
  const username = normalize(account);
  valid(typeof password === 'string' && password.length > 0 && password.length <= config.PASSWORD_MAX_LENGTH,
    '请输入有效密码');
  const user = users.findByUsername(username);
  valid(user && verifyPassword(password, user.passwordHash, user.passwordSalt), '账号或密码错误');
  if (expectedRole != null) {
    valid(Object.values(ROLE).includes(expectedRole), '请选择学生或管理员入口');
    ensure(user.role === expectedRole, ERROR_CODE.FORBIDDEN_ROLE,
      user.role === ROLE.ADMIN ? '管理员请从管理员入口登录' : '学生请从学生入口登录');
  }
  return transaction(() => issueSession(users.findById(user.id)));
}

function logout(token) {
  sessions.deleteByTokenHash(hashToken(token));
}

module.exports = { register, login, logout, me: publicUser, publicUser };
