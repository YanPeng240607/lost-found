const crypto = require('node:crypto');
const config = require('../config/app.config');
const items = require('../repos/items.repo');
const claims = require('../repos/claims.repo');
const handovers = require('../repos/handovers.repo');
const reports = require('../repos/reports.repo');
const { transaction } = require('../db/database');
const { ROLE, ITEM_STATUS, PUBLIC_STATES } = require('../constants/status');
const { PHOTO_MASK_CONFIRM } = require('../constants/messages');
const { nowIso, isDateString } = require('../utils/time');
const { locations, locationByCode, OTHER_LOCATION, inferLocation } = require('../utils/locations');
const { valid, allowed, found, text, pastDate } = require('../utils/validate');
const { parsePagination, pageResult } = require('../utils/pagination');
const { normalizedImage } = require('../middlewares/upload');
const { getItem, publisher, canView } = require('./access');
const { moveItem, moveClaim, cancelAppointments } = require('./state-machine');
const { record } = require('./operation-log.service');
const { notifyAdmins, notifyUser } = require('./notifications.service');
const views = require('./views');

const v1Keys = ['title', 'category', 'pickupPlace', 'pickupDate', 'description', 'hiddenFeature'];
const keys = [...v1Keys, 'locationCode'];

function itemFields(body) {
  const pickupPlace = text(body.pickupPlace, '拾得地点', config.ITEM_PLACE_MAX);
  const locationCode = body.locationCode === undefined ? inferLocation(pickupPlace) : body.locationCode;
  valid(locationByCode.has(locationCode), '请选择有效的地点');
  return {
    title: text(body.title, '物品名称', config.ITEM_TITLE_MAX),
    category: text(body.category, '物品类别', config.itemCategoryMax),
    pickupPlace, locationCode,
    pickupDate: pastDate(body.pickupDate, '拾得日期'),
    description: text(body.description, '简要描述', config.ITEM_DESCRIPTION_MAX),
    hiddenFeature: text(body.hiddenFeature, '隐藏核验信息', config.ITEM_HIDDEN_FEATURE_MAX)
  };
}

function hashFields(item, fields) {
  const content = [...fields.map((key) => item[key]), item.images];
  return crypto.createHash('sha256').update(JSON.stringify(content)).digest('hex');
}

function contentHash(item) {
  return 'v2:' + hashFields(item, keys);
}

function changedAfterSendBack(item) {
  if (!item.sentBackHash || item.sentBackHash.startsWith('v2:')) return contentHash(item) !== item.sentBackHash;
  return hashFields(item, v1Keys) !== item.sentBackHash ||
    (item.locationCode ?? OTHER_LOCATION) !== inferLocation(item.pickupPlace);
}

function rejectOriginal(body) {
  valid(!Object.keys(body).some((field) => /original|^raw|原图/i.test(field)), '请在本地完成涂抹，不得上传原图');
}
function requireMask(body, multipart = false) {
  rejectOriginal(body);
  valid(body.photoMaskConfirmed === true || (multipart && body.photoMaskConfirmed === 'true'),
    '请先确认「' + PHOTO_MASK_CONFIRM + '」');
}

function getItemDetail(actor, itemId) {
  const item = getItem(itemId);
  const isPublisher = actor?.id === item.publisherId;
  const isAdmin = actor?.role === ROLE.ADMIN;
  const mine = actor && !isPublisher && !isAdmin ? claims.findByItemAndUser(itemId, actor.id) : null;
  found(canView(actor, item, mine), '物品不存在或暂未公开');
  const detail = views.itemDetail(item, isPublisher || isAdmin, isAdmin);
  if (actor && !isPublisher && !isAdmin) {
    detail.myClaim = mine ? { id: mine.id, claimStatus: mine.claimStatus } : null;
  }
  if (isPublisher || isAdmin || ['SELECTED', 'COMPLETED'].includes(mine?.claimStatus)) {
    const handover = handovers.findByItem(itemId);
    detail.handoverId = handover?.id ?? null;
    detail.handoverDisputed = Boolean(handover?.disputedAt);
  }
  return detail;
}

function publicFilters(query) {
  const category = text(query.category, '类别', config.itemCategoryMax, false);
  const keyword = text(query.keyword ?? query.q, '关键词', config.ITEM_DESCRIPTION_MAX, false);
  const locationCode = query.location;
  valid(locationCode == null || locationCode === '' || locationByCode.has(locationCode), '请选择有效的地点');
  const { pickupDateFrom, pickupDateTo } = query;
  for (const date of [pickupDateFrom, pickupDateTo]) {
    valid(date == null || date === '' || isDateString(date), '拾得日期应为 YYYY-MM-DD');
  }
  valid(!pickupDateFrom || !pickupDateTo || pickupDateFrom <= pickupDateTo, '开始日期不能晚于结束日期');
  return { category, keyword, locationCode, pickupDateFrom, pickupDateTo };
}

function listHall(query) {
  const page = parsePagination(query);
  const filters = publicFilters(query);
  const status = query.itemStatus;
  valid(status == null || status === '' || PUBLIC_STATES.includes(status), '请选择可公开的物品状态');
  const result = items.list({ scope: 'hall', ...filters, statuses: status ? [status] : undefined }, page);
  return pageResult(result.list.map(views.publicItem), result.total, page);
}

function listMapItems(query) {
  const grouped = new Map(locations.map(({ code, name, zone, x, y }) => [
    code, { code, name, zone, x, y, count: 0, items: [] }
  ]));
  const other = grouped.get(OTHER_LOCATION);
  for (const row of items.listMapItems(publicFilters(query))) {
    const group = grouped.get(row.locationCode) ?? other;
    group.items.push(views.mapItem(row));
    group.count++;
  }
  grouped.delete(OTHER_LOCATION);
  return { locations: [...grouped.values()], other };
}

function listMyItems(actor, query) {
  const page = parsePagination(query);
  const filter = text(query.itemStatus, '物品状态', 200, false);
  const statuses = filter ? filter.split(',').map((s) => s.trim()) : [];
  valid(statuses.every((status) => Object.values(ITEM_STATUS).includes(status)), '物品状态不合法');
  const result = items.list({ scope: 'mine', publisherId: actor.id, statuses }, page);
  return pageResult(result.list.map(views.mineItem), result.total, page);
}

// 分两步提交：先给表单生成 id，再逐张上传并回填。未回填的记录不能进入审核队列。
function createItem(actor, body) {
  requireMask(body);
  valid(body.images === undefined || (Array.isArray(body.images) && !body.images.length),
    '请先创建发布，再上传属于本条发布的处理图');
  const fields = itemFields(body);
  return transaction(() => {
    const cutoff = new Date(Date.now() - config.duplicateSubmitWindowSeconds * 1000).toISOString();
    const duplicate = items.recentDuplicate(actor.id, fields, cutoff);
    if (duplicate) return getItemDetail(actor, duplicate.id);
    const now = nowIso();
    const id = items.insert({ ...fields, publisherId: actor.id, itemStatus: 'PENDING_AUDIT',
      maskConfirmed: 1, submittedAt: now, createdAt: now, updatedAt: now });
    record({ entityType: 'ITEM', entityId: id, action: 'CREATE', toStatus: 'PENDING_AUDIT',
      operatorId: actor.id, reason: '创建拾物信息，等待图片回填' });
    return getItemDetail(actor, id);
  });
}

function editable(actor, id) {
  const item = getItem(id);
  publisher(actor, item);
  allowed(item.itemStatus === 'SENT_BACK' || item.itemStatus === 'PENDING_AUDIT',
    '只能给待审核或已退回的物品上传处理图');
  return item;
}

async function uploadItemImages(actor, itemId, body, file) {
  editable(actor, itemId);
  requireMask(body, true);
  const image = await normalizedImage(itemId, file);
  return transaction(() => {
    // 解码在事务外执行，写入前再次核对归属和当前状态，防止与审核交叉。
    const item = editable(actor, itemId);
    const path = items.stageImage(itemId, image, config.UPLOAD_MAX_COUNT);
    allowed(item.itemStatus === 'SENT_BACK' || !item.images.length || item.images.includes(path),
      '已进入审核，暂不能替换图片');
    return { url: path };
  });
}

function readImage(actor, path) {
  const image = items.readImage(path);
  found(image && image.position !== null, '图片不存在');
  const mine = actor ? claims.findByItemAndUser(image.itemId, actor.id) : null;
  found(canView(actor, image, mine), '图片不存在');
  return Buffer.from(image.image);
}

function updateItem(actor, itemId, body) {
  return transaction(() => {
    const item = editable(actor, itemId);
    rejectOriginal(body);
    const pending = item.itemStatus === 'PENDING_AUDIT';
    const fields = Object.keys(body);
    if (pending) {
      allowed(fields.length === 1 && fields[0] === 'images', '待审核时只能回填处理图');
    } else {
      valid(fields.length && fields.every((key) => keys.includes(key) || key === 'images'), '请仅修改发布表单字段');
    }
    if (body.images !== undefined) {
      const paths = body.images;
      valid(Array.isArray(paths) && paths.length > 0 && paths.length <= config.UPLOAD_MAX_COUNT &&
        paths.every((path) => typeof path === 'string') && new Set(paths).size === paths.length,
        `请上传 1～${config.UPLOAD_MAX_COUNT} 张不同的处理图`);
      if (pending && item.images.length) {
        allowed(JSON.stringify(paths) === JSON.stringify(item.images), '已进入审核，不能替换图片');
        return getItemDetail(actor, itemId);
      }
      valid(items.applyImages(itemId, paths), '图片尚未上传或不属于本条发布，请重新上传');
    }
    const changes = { ...item, ...body };
    if (!Object.hasOwn(body, 'locationCode') &&
        (item.locationCode == null || (typeof body.pickupPlace === 'string' && body.pickupPlace.trim() !== item.pickupPlace))) {
      delete changes.locationCode;
    }
    items.update(itemId, { ...(pending ? {} : itemFields(changes)), updatedAt: nowIso() });
    record({ entityType: 'ITEM', entityId: itemId, action: pending ? 'ATTACH_IMAGES' : 'EDIT',
      operatorId: actor.id, reason: pending ? '完成处理图回填' : '按退回意见修改拾物信息' });
    if (pending) notifyAdmins({ itemId, type: 'ITEM_SUBMITTED', content: '有新的拾物信息待审核，请检查图片和描述。' });
    return getItemDetail(actor, itemId);
  });
}

function resubmitItem(actor, itemId) {
  return transaction(() => {
    const item = getItem(itemId);
    publisher(actor, item);
    allowed(item.itemStatus === 'SENT_BACK', '只有已退回的发布可以重新提交');
    allowed(changedAfterSendBack(item), '请按退回意见修改后再提交');
    valid(item.images.length && item.maskConfirmed, '请先上传并确认处理图');
    moveItem(item, 'PENDING_AUDIT', actor, 'RESUBMIT', '按退回意见修改后重新送审',
      { sendBackReason: null, sentBackHash: null, submittedAt: nowIso() });
    notifyAdmins({ itemId, type: 'ITEM_RESUBMITTED', content: '退回的发布已修改，请重新审核。' });
    return getItemDetail(actor, itemId);
  });
}

// 关闭通用收尾。通知不给未选中者发送预约细节、管理员备注或其他人的材料。
function finishItem(item, actor, status, action, reason, publicReason, declared = false) {
  const selected = claims.listByItem(item.id);
  allowed(!selected.some((claim) => claim.claimStatus === 'UNDER_REVIEW'), '请先处理待复核申请再关闭物品');
  for (const claim of selected) {
    if (['ENDED', 'COMPLETED'].includes(claim.claimStatus)) continue;
    moveClaim(claim, 'ENDED', actor, 'END_BY_CLOSE', publicReason, { endReason: publicReason });
    notifyUser(claim.userId, { itemId: item.id, type: 'ITEM_CLOSED', content: '你申请的物品已关闭。' + publicReason });
  }
  cancelAppointments(item.id, actor, publicReason);
  moveItem(item, status, actor, action, reason, {
    closeReason: reason, publisherDeclaredReturned: Number(declared), custodyConfirmed: 0
  });
}

function closeItem(actor, itemId, body) {
  return transaction(() => {
    const item = getItem(itemId);
    publisher(actor, item);
    const declarations = {
      HANDED_TO_OWNER: '线下已归还（发布者声明）', NO_LONGER_CUSTODY: '发布者不再保管', OTHER: '发布者因其他原因关闭'
    };
    valid(typeof body.declaration === 'string' && Object.hasOwn(declarations, body.declaration), '请选择关闭原因');
    const note = text(body.reason, '关闭说明', config.CLOSE_NOTE_MAX, body.declaration === 'OTHER');
    if (item.itemStatus === 'CLOSED') return getItemDetail(actor, itemId);
    allowed(PUBLIC_STATES.includes(item.itemStatus), '当前状态不能关闭发布');
    allowed(!reports.hasOpenReports(itemId) && !handovers.findByItem(itemId)?.disputedAt,
      '存在未决争议，请等待管理员处理');
    const reason = declarations[body.declaration];
    finishItem(item, actor, 'CLOSED', 'CLOSE', note ? reason + '，' + note : reason, reason,
      body.declaration === 'HANDED_TO_OWNER');
    return getItemDetail(actor, itemId);
  });
}

module.exports = { listHall, listMapItems, listMyItems, getItemDetail, createItem, uploadItemImages, readImage,
  updateItem, resubmitItem, contentHash, closeItem, finishItem };
