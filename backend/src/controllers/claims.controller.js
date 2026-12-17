const { idOf } = require('../utils/validate');
const claimsService = require('../services/claims.service');
const { asyncHandler } = require('../utils/async-handler');

const mine = asyncHandler((req, res) => {
  res.ok(claimsService.listMyClaims(req.user, req.query));
});

const supplement = asyncHandler((req, res) => {
  res.ok(claimsService.supplementClaim(req.user, idOf(req.params.id), req.body || {}));
});

const requestSupplement = asyncHandler((req, res) => {
  res.ok(claimsService.requestSupplement(req.user, idOf(req.params.id), req.body || {}));
});

const approve = asyncHandler((req, res) => {
  res.ok(claimsService.approveClaim(req.user, idOf(req.params.id)));
});

const reject = asyncHandler((req, res) => {
  res.ok(claimsService.rejectClaim(req.user, idOf(req.params.id), req.body || {}));
});

const appeal = asyncHandler((req, res) => {
  res.ok(claimsService.appealClaim(req.user, idOf(req.params.id), req.body || {}));
});

// 取消本次认领：规格 V04 的恢复待认领路径；不含在 03-api 初版清单，属已补充实现的接口
const cancel = asyncHandler((req, res) => {
  res.ok(claimsService.cancelClaim(req.user, idOf(req.params.id), req.body || {}));
});

module.exports = { mine, supplement, requestSupplement, approve, reject, appeal, cancel };
