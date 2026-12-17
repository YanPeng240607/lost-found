const config = require('../config/app.config');
const { ROLE, PUBLIC_STATES, REPORT_TYPE } = require('../constants/status');
const { transaction } = require('../db/database');
const reports = require('../repos/reports.repo');
const handovers = require('../repos/handovers.repo');
const items = require('../repos/items.repo');
const { nowIso, localTime } = require('../utils/time');
const { valid, allowed, owner, idOf, text } = require('../utils/validate');
const { getItem, getHandover, getReport, party } = require('./access');
const { record } = require('./operation-log.service');
const { notifyUser, notifyAdmins } = require('./notifications.service');
const views = require('./views');

const abnormalChoices = ['NOT_MET', 'HANDED_NOT_CONFIRMED', 'SUSPECT_IMPERSONATION', 'OTHER'];

function createReport(actor, body) {
  const type = body.reportType;
  valid(Object.values(REPORT_TYPE).includes(type) && type !== 'CLAIM_APPEAL',
    '请选择有效举报类型。认领复核须从原申请提交');
  const description = text(body.description, '情况说明', config.REPORT_DESCRIPTION_MAX);
  return transaction(() => {
    const abnormal = type === 'HANDOVER_ABNORMAL';
    const after = type === 'POST_HANDOVER_APPEAL';
    const now = nowIso();
    let item;
    let handover;
    if (abnormal || after) {
      handover = getHandover(idOf(body.handoverId));
      owner(party(actor, handover), '只有本次交接双方可提交异常或申诉');
      item = getItem(handover.itemId);
      valid(body.itemId == null || idOf(body.itemId) === item.id, '物品与交接单不匹配');
      allowed(!handover.voidedAt, '这份交接单已作废');
      if (after) {
        allowed(handover.redeemedAt, '核销后申诉只适用于已完成的交接');
      } else {
        valid(abnormalChoices.includes(body.abnormalReason), '请选择交接异常原因');
        allowed(!handover.redeemedAt && item.itemStatus === 'PENDING_HANDOVER',
          '已结束的交接不能再上报现场异常，完成后请使用申诉入口');
        allowed(!reports.hasOpenAbnormal(handover.id), '该交接已有待处理异常');
        handovers.update(handover.id, { disputedAt: now, updatedAt: now });
        if (body.abnormalReason !== 'NOT_MET') items.update(item.id, { custodyConfirmed: 0, updatedAt: now });
        record({ entityType: 'HANDOVER', entityId: handover.id, action: 'FREEZE', operatorId: actor.id,
          reason: '当事人提交异常，暂时冻结交接' });
        notifyUser(actor.id === item.publisherId ? handover.applicantId : item.publisherId,
          { itemId: item.id, type, content: '另一方提交了交接异常，交接已冻结，请等待管理员核查。' });
      }
    } else {
      item = getItem(idOf(body.itemId));
      allowed(PUBLIC_STATES.includes(item.itemStatus), '只能举报已公开的物品');
      owner(item.publisherId !== actor.id, '不能举报自己发布的物品');
      valid(body.handoverId == null && body.claimId == null, '物品举报不需要交接或认领编号');
    }
    allowed(!reports.hasDuplicate(actor.id, item.id, type), '已经提交过同类举报，请等待处理');
    const id = reports.insert({ reporterId: actor.id, itemId: item.id, claimId: handover?.claimId ?? null,
      handoverId: handover?.id ?? null, reportType: type, abnormalReason: abnormal ? body.abnormalReason : null,
      description, createdAt: now, updatedAt: now });
    record({ entityType: 'REPORT', entityId: id, operatorId: actor.id, action: 'CREATE', toStatus: 'OPEN',
      reason: after ? '提交核销后申诉，保留原核销结果' : '提交举报或交接异常' });
    notifyAdmins({ itemId: item.id, type, content: '有新的举报或申诉需要核查。' });
    return views.report(getReport(id));
  });
}

// 另一方只能向原异常单补充自己的说法，不开放他人的证据，也不创建第二张异常单。
function addStatement(actor, reportId, body) {
  return transaction(() => {
    const report = getReport(reportId);
    owner(report.peerId === actor.id, '只有本次交接的另一方可补充说明');
    allowed(report.reportType === 'HANDOVER_ABNORMAL' && !report.handledAt && !report.statement,
      '该异常已处理、已补充或不适用交接说明');
    const handover = getHandover(report.handoverId);
    allowed(!handover.voidedAt && !handover.redeemedAt && handover.disputedAt, '该交接已结束');
    const content = text(body.description, '当事人说明', config.REPORT_DESCRIPTION_MAX);
    const now = nowIso();
    reports.addStatement({ reportId, authorId: actor.id, content, createdAt: now });
    record({ entityType: 'REPORT', entityId: reportId, action: 'STATEMENT', operatorId: actor.id,
      reason: '交接另一方补充现场情况，交接保持冻结' });
    notifyAdmins({ itemId: report.itemId, type: 'REPORT_STATEMENT', content: '交接另一方已补充说明，请查看双方材料。' });
    return { reportId, submittedAt: localTime(now) };
  });
}

function listItemReports(actor, itemId) {
  getItem(itemId);
  const admin = actor.role === ROLE.ADMIN;
  return reports.listByItem(itemId).filter((row) => admin || actor.id === row.reporterId)
    .map((row) => views.report(row, admin));
}

module.exports = { createReport, addStatement, listItemReports };
