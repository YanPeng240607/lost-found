const { idOf } = require('../utils/validate');
const handoversService = require('../services/handovers.service');
const { asyncHandler } = require('../utils/async-handler');

const start = asyncHandler((req, res) => {
  res.ok(handoversService.startHandover(req.user, idOf(req.params.id)));
});

const regenerate = asyncHandler((req, res) => {
  res.ok(handoversService.regenerateCode(req.user, idOf(req.params.id)));
});

const detail = asyncHandler((req, res) => {
  res.ok(handoversService.getHandover(req.user, idOf(req.params.id)));
});

const redeem = asyncHandler((req, res) => {
  const idemKey = req.headers['idempotency-key'];
  res.ok(handoversService.redeemHandover(req.user, idemKey, req.body || {}));
});

module.exports = { start, regenerate, detail, redeem };
