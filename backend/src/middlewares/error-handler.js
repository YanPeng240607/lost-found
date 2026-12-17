// 统一错误处理：任何失败都返回 code + message + traceId，禁止静默失败
const multer = require('multer');
const config = require('../config/app.config');
const { ERROR_CODE, httpStatusOf } = require('../constants/error-code');

function notFoundHandler(req, res) {
  res.status(404).json({
    code: ERROR_CODE.NOT_FOUND,
    message: '接口不存在',
    data: null,
    traceId: req.traceId || ''
  });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (res.headersSent) {
    return next(err);
  }

  let code = ERROR_CODE.SERVER_ERROR;
  let message = '服务端异常，请稍后重试';
  let data = null;
  let httpStatus = httpStatusOf(ERROR_CODE.SERVER_ERROR);

  if (err && err.isAppError) {
    code = err.code;
    message = err.message;
    data = err.data;
    httpStatus = err.httpStatus;
  } else if (err instanceof multer.MulterError) {
    code = ERROR_CODE.INVALID_PARAM;
    httpStatus = 200;
    if (err.code === 'LIMIT_FILE_SIZE') {
      message = `图片大小超过 ${config.UPLOAD_MAX_MB}MB 限制`;
    } else if (err.code === 'LIMIT_UNEXPECTED_FILE') {
      message = '上传字段或图片数量不符合要求';
    } else {
      message = `图片上传失败：${err.message}`;
    }
  } else if (err && (err.message === 'Multipart: Boundary not found' || err.message === 'Unexpected end of form')) {
    code = ERROR_CODE.INVALID_PARAM;
    httpStatus = 200;
    message = '上传表单不完整，请重新选择处理图';
  } else if (err && err.type === 'entity.parse.failed') {
    code = ERROR_CODE.INVALID_PARAM;
    httpStatus = 200;
    message = '请求体不是合法的 JSON';
  } else if (err && err.type === 'entity.too.large') {
    code = ERROR_CODE.INVALID_PARAM;
    httpStatus = 200;
    message = '请求体过大';
  } else {
    // 仅打印异常类型与追踪号，避免将凭证、表单或 SQL 内容写进日志。
    console.error(`[${req.traceId}] 未处理异常`, err.name, err.code);
  }

  res.status(httpStatus).json({
    code,
    message,
    data,
    traceId: req.traceId || ''
  });
}

module.exports = { notFoundHandler, errorHandler };
