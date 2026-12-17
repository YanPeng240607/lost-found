// 每个请求生成 traceId，并挂载统一成功响应方法 res.ok
const crypto = require('crypto');

function buildTraceId() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  const ymd = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const hms = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  const rand = crypto.randomBytes(8).toString('hex');
  return `${ymd}-${hms}-${rand}`;
}

function traceMiddleware(req, res, next) {
  req.traceId = buildTraceId();
  res.setHeader('X-Trace-Id', req.traceId);
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.ok = (data = null, options = {}) => {
    res.status(options.status || 200).json({
      code: 0,
      message: options.message || 'ok',
      data: data === undefined ? null : data,
      traceId: req.traceId
    });
  };
  next();
}

module.exports = { traceMiddleware };
