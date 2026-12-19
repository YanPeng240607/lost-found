const config = require('../config/app.config');
const categories = require('../../../shared/categories.json');
const { LOST_REPORT_STATUS } = require('../constants/status');
const { transaction } = require('../db/database');
const reports = require('../repos/lost-reports.repo');
const { locationByCode } = require('../utils/locations');
const { splitKeywords } = require('../utils/match-keywords');
const { parsePagination, pageResult } = require('../utils/pagination');
const { nowIso, localTime } = require('../utils/time');
const { allowed, found, owner, pastDate, text, valid } = require('../utils/validate');

const fieldNames = ['category', 'locationCode', 'keywords', 'lostDate'];

function fieldsOf(body) {
  const category = text(body.category, '物品类别', config.itemCategoryMax, false) || null;
  const locationCode = body.locationCode === '' ? null : body.locationCode ?? null;
  const lostDate = body.lostDate === '' || body.lostDate == null ? null : pastDate(body.lostDate, '丢失日期');
  valid(!category || categories.includes(category), '请选择有效的物品类别');
  valid(locationCode === null || locationByCode.has(locationCode), '请选择有效的地点');

  const rawKeywords = body.keywords ?? '';
  valid(typeof rawKeywords === 'string' && !rawKeywords.includes('\0'), '请填写有效的关键词');
  const tokens = splitKeywords(rawKeywords);
  valid(!rawKeywords.trim() || tokens.length > 0, '请填写有效的关键词');
  valid(tokens.length <= config.LOST_REPORT_KEYWORD_MAX_COUNT,
    `最多填写 ${config.LOST_REPORT_KEYWORD_MAX_COUNT} 个关键词`);
  valid(tokens.every((token) => [...token].length <= config.LOST_REPORT_KEYWORD_MAX_LENGTH),
    `每个关键词不能超过 ${config.LOST_REPORT_KEYWORD_MAX_LENGTH} 字`);
  valid(category || tokens.length, '请至少选择一个类别或填写一个关键词');
  return { category, locationCode, keywords: tokens.join(' ') || null, lostDate };
}

function validateBody(body, required) {
  const fields = Object.keys(body);
  valid(!Array.isArray(body) && (!required || fields.length > 0) && fields.every((field) => fieldNames.includes(field)),
    '请仅填写寻物提醒表单字段');
}

function view({ id, category, locationCode, keywords, lostDate, status, createdAt, updatedAt }) {
  return { id, category, locationCode, keywords, lostDate, status,
    createdAt: localTime(createdAt), updatedAt: localTime(updatedAt) };
}

function getOwned(actor, id) {
  const row = reports.findById(id);
  found(row, '寻物提醒不存在');
  owner(actor.id === row.userId, '只能查看或操作自己的寻物提醒');
  return row;
}

function checkActiveLimit(userId) {
  valid(reports.countActive(userId) < config.LOST_REPORT_ACTIVE_LIMIT_PER_USER,
    '有效的寻物提醒已达上限，请先关闭已有提醒');
}

function listMine(actor, query) {
  const page = parsePagination(query);
  const status = query.status;
  valid(status == null || status === '' || Object.values(LOST_REPORT_STATUS).includes(status), '请选择有效的订阅状态');
  const result = reports.listByUser(actor.id, status, page);
  return pageResult(result.list.map(view), result.total, page);
}

function create(actor, body) {
  validateBody(body, false);
  const fields = fieldsOf(body);
  return transaction(() => {
    checkActiveLimit(actor.id);
    const now = nowIso();
    const id = reports.insert({ ...fields, userId: actor.id, status: LOST_REPORT_STATUS.ACTIVE,
      createdAt: now, updatedAt: now });
    return view(reports.findById(id));
  });
}

function edit(actor, id, body) {
  return transaction(() => {
    const row = getOwned(actor, id);
    allowed(row.status === LOST_REPORT_STATUS.ACTIVE, '请先重新开启这条寻物提醒');
    validateBody(body, true);
    reports.update(id, { ...fieldsOf({ ...row, ...body }), updatedAt: nowIso() });
    return view(reports.findById(id));
  });
}

function setStatus(actor, id, status) {
  return transaction(() => {
    const row = getOwned(actor, id);
    if (row.status === status) return view(row);
    if (status === LOST_REPORT_STATUS.ACTIVE) checkActiveLimit(actor.id);
    reports.update(id, { status, updatedAt: nowIso() });
    return view(reports.findById(id));
  });
}

const detail = (actor, id) => view(getOwned(actor, id));
const close = (actor, id) => setStatus(actor, id, LOST_REPORT_STATUS.CLOSED);
const reopen = (actor, id) => setStatus(actor, id, LOST_REPORT_STATUS.ACTIVE);

module.exports = { listMine, detail, create, edit, close, reopen };
