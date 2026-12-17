const config = require('../config/app.config');
const { idOf, valid } = require('./validate');

function parsePagination(query, defaultSize = config.PAGE_SIZE_DEFAULT) {
  const page = idOf(query.page ?? 1);
  const size = Math.min(idOf(query.size ?? defaultSize), config.PAGE_SIZE_MAX);
  const offset = (page - 1) * size;
  valid(Number.isSafeInteger(offset), '页码过大');
  return { page, size, offset, limit: size };
}

function pageResult(list, total, { page, size }) {
  return { list, total, page, size };
}

module.exports = { parsePagination, pageResult };
