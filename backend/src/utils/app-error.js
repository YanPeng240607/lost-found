const { httpStatusOf } = require('../constants/error-code');

// 业务异常：统一由错误处理中间件转成 { code, message, data, traceId }
class AppError extends Error {
  constructor(code, message, options = {}) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.httpStatus = options.httpStatus || httpStatusOf(code);
    this.data = options.data === undefined ? null : options.data;
    this.isAppError = true;
  }
}

module.exports = { AppError };
