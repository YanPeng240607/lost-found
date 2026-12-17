const config = require('../config/app.config');
const { ROLE } = require('../constants/status');
const { ERROR_CODE } = require('../constants/error-code');
const { transaction } = require('../db/database');
const claims = require('../repos/claims.repo');
const handovers = require('../repos/handovers.repo');
const reports = require('../repos/reports.repo');
const { getItem, getClaim, publisher, notDisputed } = require('./access');
const { moveClaim, moveItem, cancelAppointments } = require('./state-machine');
const { notifyUser, notifyAdmins } = require('./notifications.service');
const { record } = require('./operation-log.service');
const { nowIso } = require('../utils/time');
const { text, reason, valid, allowed, ensure, owner, pastDate } = require('../utils/validate');
const { parsePagination, pageResult } = require('../utils/pagination');
const views = require('./views');

function claimFields(body) {
  return {
    lostDate: pastDate(body.lostDate, '遗失日期'),
    lostPlace: text(body.lostPlace, '遗失地点', config.CLAIM_LOST_PLACE_MAX),
    description: text(body.description, '未公开特征说明', config.CLAIM_DESCRIPTION_MAX)
  };
}

// 避免将核验答案直接抄入反馈。自由文字仍需发布者按实物谨慎核对。
function feedback(item, value, label) {
  const message = reason(value, label, config.CLAIM_REASON_MAX);
  const compact = (s) => s.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
  const hidden = item.hiddenFeature;
  const tokens = [hidden, ...hidden.split(/[、，,。；;：:\n]/), ...(hidden.match(/[A-Za-z0-9]{3,}/g) || [])];
  const copy = compact(message);
  valid(!tokens.map(compact).some((token) => token && copy.includes(token)),
    '请使用中性说明，不要在反馈中公开核验答案');
  return message;
}

function createClaim(actor, itemId, body) {
  return transaction(() => {
    const item = getItem(itemId);
    ensure(actor.id !== item.publisherId, ERROR_CODE.SELF_CLAIM, '不能认领自己发布的物品');
    allowed(item.itemStatus === 'AVAILABLE', '当前物品暂停接受认领');
    ensure(!claims.findByItemAndUser(itemId, actor.id), ERROR_CODE.DUPLICATE_CLAIM,
      '你已提交过认领申请，请在原申请内查看或补充');
    const now = nowIso();
    const id = claims.insert({ itemId, userId: actor.id, ...claimFields(body),
      claimStatus: 'PENDING_VERIFY', createdAt: now, updatedAt: now });
    record({ entityType: 'CLAIM', entityId: id, action: 'CREATE', toStatus: 'PENDING_VERIFY',
      operatorId: actor.id, reason: '提交认领申请' });
    notifyUser(item.publisherId, { itemId, type: 'CLAIM_CREATED', content: '收到新认领申请，请对照实物核验。' });
    return views.claim(getClaim(id));
  });
}

function listItemClaims(actor, itemId) {
  const item = getItem(itemId);
  if (actor.role !== ROLE.ADMIN) publisher(actor, item);
  return claims.listByItem(itemId).map(views.claim);
}

function listMyClaims(actor, query) {
  const page = parsePagination(query);
  const result = claims.list({ userId: actor.id }, page);
  return pageResult(result.list.map(views.claim), result.total, page);
}

function supplementClaim(actor, id, body) {
  return transaction(() => {
    const claim = getClaim(id);
    owner(claim.userId === actor.id, '只能补充本人的认领申请');
    const item = getItem(claim.itemId);
    allowed(item.itemStatus === 'AVAILABLE' && claim.claimStatus === 'PENDING_SUPPLEMENT',
      '当前申请不需要补充材料');
    moveClaim(claim, 'PENDING_VERIFY', actor, 'SUPPLEMENT', '申请人在原申请内补充材料',
      { ...claimFields(body), supplementReason: null });
    notifyUser(item.publisherId, { itemId: item.id, type: 'SUPPLEMENTED', content: '申请人已补充材料，请再次核验。' });
    return views.claim(getClaim(id));
  });
}

function verify(actor, id, body, target) {
  return transaction(() => {
    const claim = getClaim(id);
    const item = getItem(claim.itemId);
    publisher(actor, item);
    if (target === 'REJECTED' && claim.claimStatus === target) return views.claim(claim);
    allowed(item.itemStatus === 'AVAILABLE', '物品暂时不能核验申请');
    const reject = target === 'REJECTED';
    allowed(claim.claimStatus === 'PENDING_VERIFY' || (reject && claim.claimStatus === 'PENDING_SUPPLEMENT'),
      '只有待核验的申请可要求补充，已选定或已结束的申请不能拒绝');
    const note = feedback(item, body.reason, reject ? '拒绝原因' : '补充要求');
    moveClaim(claim, target, actor, reject ? 'REJECT' : 'REQUEST_SUPPLEMENT', note,
      reject ? { rejectReason: note, supplementReason: null } : { supplementReason: note });
    notifyUser(claim.userId, { itemId: item.id, type: target,
      content: reject ? '申请未通过，请到我的申请查看原因。' : '请在原认领申请内补充材料。' });
    return views.claim(getClaim(id));
  });
}
const requestSupplement = (actor, id, body) => verify(actor, id, body, 'PENDING_SUPPLEMENT');
const rejectClaim = (actor, id, body) => verify(actor, id, body, 'REJECTED');

function approveClaim(actor, id) {
  // 在拿到写锁以后重新读取双方和所有申请。并发请求只有第一个能通过状态校验。
  return transaction(() => {
    const claim = getClaim(id);
    const item = getItem(claim.itemId);
    publisher(actor, item);
    allowed(item.itemStatus === 'AVAILABLE' && claim.claimStatus === 'PENDING_VERIFY',
      '只能选择待认领物品的待核验申请');
    const others = claims.listByItem(item.id).filter((row) => row.id !== id);
    allowed(!others.some((row) => row.claimStatus === 'UNDER_REVIEW'), '有认领复核待管理员处理，暂不能选定');
    moveClaim(claim, 'SELECTED', actor, 'APPROVE', '对照实物核验通过');
    for (const other of others) {
      if (!['PENDING_VERIFY', 'PENDING_SUPPLEMENT'].includes(other.claimStatus)) continue;
      moveClaim(other, 'SUSPENDED', actor, 'SUSPEND', '已选定另一份申请，暂挂等待结果', { supplementReason: null });
      notifyUser(other.userId, { itemId: item.id, type: 'CLAIM_SUSPENDED', content: '该物品已选定其他申请，你的申请暂挂。' });
    }
    moveItem(item, 'CLAIMING', actor, 'APPROVE_CLAIM', '已选定一名认领者，等待预约');
    notifyUser(claim.userId, { itemId: item.id, type: 'CLAIM_SELECTED', content: '认领申请已通过，请等待发布者提出预约。' });
    return views.claim(getClaim(id));
  });
}

function appealClaim(actor, id, body) {
  return transaction(() => {
    const claim = getClaim(id);
    owner(claim.userId === actor.id, '只能为本人的申请提出复核');
    allowed(claim.claimStatus === 'REJECTED' && !claim.appealedAt, '仅被拒绝的申请可复核一次');
    allowed(getItem(claim.itemId).itemStatus === 'AVAILABLE', '物品已进入交接或已结束，不能重开认领');
    const note = reason(body.reason, '复核理由', config.CLAIM_REASON_MAX);
    const now = nowIso();
    moveClaim(claim, 'UNDER_REVIEW', actor, 'APPEAL', '申请管理员复核', { appealedAt: now, appealReason: note });
    const reportId = reports.insert({ itemId: claim.itemId, claimId: id, reporterId: actor.id,
      reportType: 'CLAIM_APPEAL', description: note, createdAt: now, updatedAt: now });
    record({ entityType: 'REPORT', entityId: reportId, action: 'CREATE', operatorId: actor.id,
      toStatus: 'OPEN', reason: '收到认领复核申请' });
    notifyAdmins({ itemId: claim.itemId, type: 'CLAIM_APPEAL', content: '有认领申请需要复核，请查看原申请与拒绝原因。' });
    return views.claim(getClaim(id));
  });
}

// 预约页的放弃和发布者的取消共用一条事务路径。客户端参数不能覆盖数据库的保管事实。
function cancelClaim(actor, id, body) {
  return transaction(() => {
    const claim = getClaim(id);
    const item = getItem(claim.itemId);
    const isPublisher = actor.id === item.publisherId;
    owner(isPublisher || actor.id === claim.userId, '只有认领双方可以取消此次认领');
    if (claim.claimStatus === 'ENDED' && item.itemStatus === 'AVAILABLE') return views.claim(claim);
    allowed(claim.claimStatus === 'SELECTED' && ['CLAIMING', 'PENDING_HANDOVER'].includes(item.itemStatus),
      '当前认领未被选定或已经结束');
    const note = reason(body.reason, '取消原因', config.APPOINTMENT_REASON_MAX);
    const handover = handovers.findByItem(item.id);
    notDisputed(handover);
    ensure(item.custodyConfirmed && !reports.hasOpenReports(item.id) &&
      (!isPublisher || body.custodyConfirmed === true) && body.custodyConfirmed !== false &&
      (!handover?.startedAt || (isPublisher && body.custodyConfirmed === true)),
      ERROR_CODE.CUSTODY_UNCERTAIN, '请先由发布者确认物品仍在手中，并排除未决争议');
    cancelAppointments(item.id, actor, '已取消本次认领');
    moveClaim(claim, 'ENDED', actor, 'CANCEL_CLAIM', note, { endReason: note });
    for (const other of claims.listByItem(item.id)) {
      if (other.claimStatus !== 'SUSPENDED') continue;
      moveClaim(other, 'PENDING_VERIFY', actor, 'RESTORE', '保管已确认，恢复核验');
      notifyUser(other.userId, { itemId: item.id, type: 'RESUME_VERIFY', content: '原认领已取消，你的申请已恢复待核验。' });
    }
    // 先取消已生效预约，再取消选定，严格按物品白名单退回待认领。
    if (item.itemStatus === 'PENDING_HANDOVER') {
      moveItem(item, 'CLAIMING', actor, 'CANCEL_APPOINTMENT', '已取消交接预约');
    }
    moveItem(getItem(item.id), 'AVAILABLE', actor, 'CANCEL_CLAIM', '确认未交物且无未决争议，恢复待认领');
    notifyUser(isPublisher ? claim.userId : item.publisherId, { itemId: item.id, type: 'CLAIM_CANCELLED',
      content: '对方已取消本次认领。' + note });
    return views.claim(getClaim(id));
  });
}

module.exports = { createClaim, listItemClaims, listMyClaims, supplementClaim, requestSupplement,
  approveClaim, rejectClaim, appealClaim, cancelClaim };
