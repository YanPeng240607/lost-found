const config = require('../config/app.config');
const { ITEM_STATUS, CLAIM_STATUS, ROLE, TERMINAL_STATES } = require('../constants/status');
const { transaction } = require('../db/database');
const items = require('../repos/items.repo');
const claims = require('../repos/claims.repo');
const appointments = require('../repos/appointments.repo');
const handovers = require('../repos/handovers.repo');
const users = require('../repos/users.repo');
const sessions = require('../repos/sessions.repo');
const reports = require('../repos/reports.repo');
const logs = require('../repos/logs.repo');
const { getItem, getClaim, getHandover, getReport } = require('./access');
const { moveItem, moveClaim } = require('./state-machine');
const { contentHash, finishItem } = require('./items.service');
const { publicUser } = require('./auth.service');
const { notifyUser } = require('./notifications.service');
const { notifyForApprovedItem } = require('./matching.service');
const { record } = require('./operation-log.service');
const { nowIso } = require('../utils/time');
const { ensure, idOf, valid, allowed, reason, text } = require('../utils/validate');
const { ERROR_CODE } = require('../constants/error-code');
const { parsePagination, pageResult } = require('../utils/pagination');
const views = require('./views');

const adminReason = (body) => reason(body.reason, '处理原因', config.ADMIN_REASON_MAX);
const adminItem = (item) => views.itemDetail(item, true, true);

function listItems(actor, query) {
  const page = parsePagination(query, config.ADMIN_PAGE_SIZE);
  const status = query.itemStatus;
  valid(!status || Object.values(ITEM_STATUS).includes(status), '物品状态不合法');
  const result = items.list({ scope: 'admin', statuses: status ? [status] : [],
    keyword: text(query.keyword, '关键词', config.ITEM_DESCRIPTION_MAX, false) }, page);
  return pageResult(result.list.map(adminItem), result.total, page);
}

function itemLogs(actor, id) {
  getItem(id);
  return logs.listByEntity('ITEM', id).filter((entry) => entry.toStatus).map(views.log);
}

function getItemAudit(actor, id) {
  const item = getItem(id);
  const handover = handovers.findByItem(id);
  return {
    item: adminItem(item),
    handover: handover ? views.handover(handover) : null,
    claims: claims.listByItem(id).map(views.claim),
    appointments: appointments.listByItem(id).map(views.appointment),
    reports: reports.listByItem(id).map((row) => views.report(row, true)),
    logs: logs.listForItem(id).map(views.log)
  };
}

function audit(actor, id, body, approve) {
  return transaction(() => {
    const item = getItem(id);
    const target = approve ? 'AVAILABLE' : 'SENT_BACK';
    const note = approve ? '内容及隐私审核通过' : adminReason(body);
    if (item.itemStatus === target) return adminItem(item);
    allowed(item.itemStatus === 'PENDING_AUDIT', '只能审核待审核的发布');
    allowed(item.maskConfirmed && item.images.length, '处理图尚未回填，暂不能审核');
    moveItem(item, target, actor, approve ? 'AUDIT_APPROVE' : 'SEND_BACK', note, {
      sendBackReason: approve ? null : note, sentBackHash: approve ? null : contentHash(item)
    });
    notifyUser(item.publisherId, { itemId: id, type: target,
      content: approve ? '你的发布已通过审核，可在失物大厅查看。' : '发布已退回。' + note });
    const updated = getItem(id);
    if (approve) notifyForApprovedItem(updated);
    return adminItem(updated);
  });
}
const approveItem = (actor, id) => audit(actor, id, {}, true);
const sendBackItem = (actor, id, body) => audit(actor, id, body, false);

function close(actor, id, body, abnormal) {
  return transaction(() => {
    const item = getItem(id);
    const note = adminReason(body);
    const status = abnormal ? 'CLOSED_ABNORMAL' : 'CLOSED';
    if (item.itemStatus === status) return adminItem(item);
    if (!abnormal) allowed(!handovers.findByItem(id)?.disputedAt, '交接尚有争议，请核查后使用异常关闭');
    finishItem(item, actor, status, abnormal ? 'CLOSE_ABNORMAL' : 'TAKEDOWN', note,
      abnormal ? '管理员异常关闭，未认定归还。' : '管理员已下架该发布。');
    notifyUser(item.publisherId, { itemId: id, type: status,
      content: abnormal ? '因交付证据不足，管理员已异常关闭本次发布。' : '管理员已下架你的发布。' });
    return adminItem(getItem(id));
  });
}
const takedownItem = (actor, id, body) => close(actor, id, body, false);
const closeAbnormalItem = (actor, id, body) => close(actor, id, body, true);

// 已完成核销的证据不可修改。更正只追加依据，绝不能把异常关闭改判成已归还。
function correctItem(actor, id, body) {
  return transaction(() => {
    const item = getItem(id);
    const note = adminReason(body);
    allowed(TERMINAL_STATES.includes(item.itemStatus) && body.targetStatus == null,
      '更正只能追加终态说明，不允许指定新的物品状态');
    record({ entityType: 'ITEM', entityId: id, operatorId: actor.id, action: 'CORRECT_RESULT', reason: note });
    return adminItem(item);
  });
}

function listClaims(actor, query) {
  const page = parsePagination(query, config.ADMIN_PAGE_SIZE);
  valid(!query.claimStatus || Object.values(CLAIM_STATUS).includes(query.claimStatus), '申请状态不合法');
  const result = claims.list({ status: query.claimStatus }, page);
  return pageResult(result.list.map(views.claim), result.total, page);
}

function listReports(actor, query) {
  const page = parsePagination(query, config.ADMIN_PAGE_SIZE);
  valid(query.handled == null || ['true', 'false'].includes(query.handled), '请指定有效的处理状态');
  const result = reports.list(query.handled == null ? null : query.handled === 'true', page);
  return pageResult(result.list.map((row) => views.report(row, true)), result.total, page);
}

function review(actor, report, decision, note) {
  const claim = getClaim(report.claimId);
  allowed(claim.claimStatus === 'UNDER_REVIEW', '该申请不在复核中');
  if (decision === 'REOPEN_VERIFY') {
    allowed(getItem(claim.itemId).itemStatus === 'AVAILABLE', '物品已锁定，不能重新核验');
    moveClaim(claim, 'PENDING_VERIFY', actor, 'REOPEN_VERIFY', note, { rejectReason: null });
  } else {
    valid(decision === 'MAINTAIN_REJECT', '请选择复核结论');
    moveClaim(claim, 'REJECTED', actor, 'MAINTAIN_REJECT', note);
    moveClaim(getClaim(claim.id), 'ENDED', actor, 'END_REVIEW', '复核维持拒绝', { endReason: '复核维持拒绝' });
  }
  notifyUser(claim.userId, { itemId: claim.itemId, type: 'CLAIM_REVIEWED',
    content: decision === 'REOPEN_VERIFY' ? '已退回发布者重新核验。' : '复核维持拒绝，本次认领已结束。' });
}

function restrictAccount(actor, report, body, note, now) {
  const item = getItem(report.itemId);
  const otherId = item.publisherId === report.reporterId && report.claimId
    ? getClaim(report.claimId).userId : item.publisherId;
  const target = body.targetUserId == null ? otherId : idOf(body.targetUserId);
  valid([report.reporterId, otherId].includes(target) && users.findById(target)?.role === ROLE.STUDENT,
    '只能限制本次举报涉及的学生账号');
  users.updateAccountStatus(target, 'LIMITED', now);
  sessions.revokeUser(target);
  record({ entityType: 'USER', entityId: target, action: 'RESTRICT_ACCOUNT',
    operatorId: actor.id, toStatus: 'LIMITED', reason: note });
  return target;
}

// 解冻与取消认领为两个独立动作。若保管事实不明，管理员须先核实，不凭解冻动作自动认定。
function setFreeze(actor, handover, freeze, body, note) {
  allowed(!handover.redeemedAt && !handover.voidedAt && handover.itemStatus === 'PENDING_HANDOVER',
    '不能更改已结束的交接单');
  const item = getItem(handover.itemId);
  const now = nowIso();
  const action = freeze ? 'FREEZE_HANDOVER' : 'UNFREEZE_HANDOVER';
  if (!freeze) {
    allowed(handover.disputedAt, '该交接未冻结');
    if (!item.custodyConfirmed) {
      ensure(body.custodyConfirmed === true, ERROR_CODE.CUSTODY_UNCERTAIN,
        '请核实物品仍在发布者手中，证据不足时保留争议或异常关闭');
      items.update(item.id, { custodyConfirmed: 1, updatedAt: now });
      record({ entityType: 'ITEM', entityId: item.id, action: 'VERIFY_CUSTODY', operatorId: actor.id, reason: note });
    }
  }
  handovers.update(handover.id, { disputedAt: freeze ? handover.disputedAt || now : null, updatedAt: now });
  record({ entityType: 'HANDOVER', entityId: handover.id, operatorId: actor.id, action, reason: note });
  for (const userId of [handover.publisherId, handover.applicantId]) {
    notifyUser(userId, { itemId: item.id, type: action, content: freeze ?
      '管理员维持交接冻结，请等待进一步核查。' : '管理员已解除冻结，请双方重新确认交接进度。' });
  }
}

// 已结案且维持冻结时，后续查明事实可单独追加解冻记录，保留原处理意见。
function unfreezeItem(actor, id, body) {
  return transaction(() => {
    const handover = handovers.findByItem(id);
    allowed(handover?.disputedAt && !reports.hasOpenAbnormal(handover.id),
      '请先从待处理的交接异常中核查；只有已处理且仍冻结的交接可在此解冻');
    setFreeze(actor, handover, false, body, adminReason(body));
    return getItemAudit(actor, id);
  });
}

function resolveReport(actor, id, body, decision) {
  return transaction(() => {
    const row = getReport(id);
    allowed(!row.handledAt, '该举报已处理，请勿重复提交');
    const action = body.action;
    const note = adminReason(body);
    const now = nowIso();
    const freeze = action === 'FREEZE_HANDOVER';
    valid(['FREEZE_HANDOVER', 'UNFREEZE_HANDOVER', 'MARK_DISPUTED', 'CORRECT_RESULT',
      'RESTRICT_ACCOUNT'].includes(action), '请选择处理动作');
    if (freeze || action === 'UNFREEZE_HANDOVER') {
      valid(row.reportType === 'HANDOVER_ABNORMAL' && row.handoverId, '只能对交接异常执行冻结或解冻');
      setFreeze(actor, getHandover(row.handoverId), freeze, body, note);
    }
    if (row.reportType === 'CLAIM_APPEAL') {
      // 复核只决定是否回到发布者核验，管理员不能替发布者选定申请。
      valid(action === 'CORRECT_RESULT' && decision, '请从原申请的复核入口选择结论');
      review(actor, row, decision, note);
    }
    const restrictedUserId = action === 'RESTRICT_ACCOUNT' ? restrictAccount(actor, row, body, note, now) : null;
    reports.update(id, { handledAt: now, handledBy: actor.id, handleAction: action,
      handleReason: note, restrictedUserId, updatedAt: now });
    record({ entityType: 'REPORT', entityId: id, action, operatorId: actor.id,
      fromStatus: 'OPEN', toStatus: 'HANDLED', reason: note });
    notifyUser(row.reporterId, { itemId: row.itemId, type: 'REPORT_HANDLED', content: '管理员已处理你提交的举报或申诉。' });
    return views.report(getReport(id), true);
  });
}

const handleReport = (actor, id, body) => resolveReport(actor, id, body, null);

function reviewClaim(actor, id, body) {
  const report = reports.findAppeal(id);
  allowed(report, '没有待处理的复核申请');
  valid(['MAINTAIN_REJECT', 'REOPEN_VERIFY'].includes(body.action), '请选择复核结论');
  resolveReport(actor, report.id, { action: 'CORRECT_RESULT', reason: body.reason }, body.action);
  return views.claim(getClaim(id));
}

function listLogs(actor, query) {
  const page = parsePagination(query, config.ADMIN_PAGE_SIZE);
  const result = logs.listAll({ ...page, entityType: text(query.entityType, '记录类型', 32, false),
    entityId: query.entityId == null ? 0 : idOf(query.entityId) });
  return pageResult(result.list.map(views.log), result.total, page);
}

function listUsers(actor, query) {
  const page = parsePagination(query, config.ADMIN_PAGE_SIZE);
  const result = users.list({ ...page, keyword: text(query.keyword, '关键词', 32, false) });
  return pageResult(result.list.map((user) => ({ ...publicUser(user), accountStatus: user.accountStatus })), result.total, page);
}

module.exports = { listItems, getItemAudit, itemLogs, approveItem, sendBackItem, takedownItem, closeAbnormalItem,
  correctItem, unfreezeItem, listClaims, reviewClaim, listReports, handleReport, listLogs, listUsers };
