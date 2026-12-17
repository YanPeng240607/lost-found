// 鉴权中间件：Bearer 令牌 -> 会话 -> 用户；服务端每次请求都校验身份、角色
const { ERROR_CODE } = require('../constants/error-code');
const { ROLE } = require('../constants/status');
const { AppError } = require('../utils/app-error');
const { hashToken } = require('../utils/token');
const sessionsRepo = require('../repos/sessions.repo');

function resolveUser(req) {
  const header = req.headers.authorization || '';
  if (!header.startsWith('Bearer ')) {
    return null;
  }
  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    return null;
  }
  return sessionsRepo.findUserByTokenHash(hashToken(token));
}

function optionalAuth(req, res, next) {
  try {
    req.user = resolveUser(req);
    // 受限账号不能从允许游客的详情接口继续取得原有私有字段。
    if (req.user?.accountStatus === 'LIMITED') req.user = null;
    next();
  } catch (error) {
    next(error);
  }
}

function loadUserOrFail(req) {
  const user = req.user || resolveUser(req);
  if (!user) {
    throw new AppError(ERROR_CODE.UNAUTHENTICATED, '未登录或会话已失效，请重新登录');
  }
  if (user.accountStatus === 'LIMITED') {
    throw new AppError(ERROR_CODE.FORBIDDEN_ROLE, '账号已被限制，不能执行该操作');
  }
  req.user = user;
  return user;
}

function requireLogin(req, res, next) {
  try {
    loadUserOrFail(req);
    next();
  } catch (error) {
    next(error);
  }
}

function requireAdmin(req, res, next) {
  try {
    const user = loadUserOrFail(req);
    if (user.role !== ROLE.ADMIN) {
      throw new AppError(ERROR_CODE.FORBIDDEN_ROLE, '仅管理员可以访问管理后台');
    }
    next();
  } catch (error) {
    next(error);
  }
}

function requireStudent(req, res, next) {
  try {
    const user = loadUserOrFail(req);
    if (user.role !== ROLE.STUDENT) {
      throw new AppError(ERROR_CODE.FORBIDDEN_ROLE, '该操作仅限学生用户');
    }
    next();
  } catch (error) {
    next(error);
  }
}

module.exports = { optionalAuth, requireLogin, requireAdmin, requireStudent };
