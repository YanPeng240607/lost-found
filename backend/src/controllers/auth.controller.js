const authService = require('../services/auth.service');
const { asyncHandler } = require('../utils/async-handler');

function bearerToken(req) {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice('Bearer '.length).trim() : '';
}

const register = asyncHandler((req, res) => {
  const result = authService.register(req.body || {});
  res.ok(result, { status: 201, message: '注册成功' });
});

const login = asyncHandler((req, res) => {
  res.ok(authService.login(req.body || {}));
});

const logout = asyncHandler((req, res) => {
  authService.logout(bearerToken(req));
  res.ok(null);
});

const me = asyncHandler((req, res) => {
  res.ok(authService.me(req.user));
});

module.exports = { register, login, logout, me };
