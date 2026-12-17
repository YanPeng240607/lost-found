const crypto = require('node:crypto');
const config = require('../config/app.config');
const { ERROR_CODE } = require('../constants/error-code');
const { ROLE } = require('../constants/status');
const { CLAIM_RECEIVE_CONFIRM } = require('../constants/messages');
const { transaction } = require('../db/database');
const handovers = require('../repos/handovers.repo');
const reports = require('../repos/reports.repo');
const idempotency = require('../repos/idempotency.repo');
const claims = require('../repos/claims.repo');
const appointments = require('../repos/appointments.repo');
const { AppError } = require('../utils/app-error');
const { ensure, allowed, owner, valid, idOf, found } = require('../utils/validate');
const { nowIso, addMinutesIso, isPast } = require('../utils/time');
const { digest, codeOf } = require('../utils/secret');
const { getHandover: load, getClaim, getItem, party, notDisputed } = require('./access');
const { processDue } = require('./appointments.service');
const { moveItem, moveClaim, moveAppointment } = require('./state-machine');
const { notifyUser } = require('./notifications.service');
const { record } = require('./operation-log.service');
const views = require('./views');

function getHandover(actor, id) {
  processDue();
  const row = load(id);
  owner(actor.role === ROLE.ADMIN || party(actor, row), '只有本次交接双方和管理员可以查看');
  found(!row.voidedAt || actor.role === ROLE.ADMIN, '交接单已作废，请查看最新预约');
  // 即使是发布者，普通状态查询也不返回交接码。
  const pending = row.disputedAt && !row.voidedAt ? reports.openAbnormal(row.id) : null;
  return {
    ...views.handover(row), ...(row.voidedAt ? { voided: true } : {}),
    ...(pending?.peerId === actor.id && !pending.statement ? { statementReportId: pending.id } : {})
  };
}

function ready(row) {
  ensure(!row.redeemedAt, ERROR_CODE.HANDOVER_CODE_REDEEMED, '交接已完成，不可重复核销');
  allowed(!row.voidedAt && row.itemStatus === 'PENDING_HANDOVER' &&
    row.claimStatus === 'SELECTED' && row.appointmentStatus === 'CONFIRMED', '交接单已失效，请查看最新预约');
  notDisputed(row);
  const item = getItem(row.itemId);
  ensure(item.custodyConfirmed, ERROR_CODE.CUSTODY_UNCERTAIN, '物品保管状态待核查，请联系管理员');
  return item;
}

function issueCode(actor, id, rotate) {
  processDue();
  return transaction(() => {
    const row = load(id);
    owner(row.publisherId === actor.id, '只有发布者可以生成交接码');
    ready(row);
    const previous = row.codeNonce ? codeOf(id, row.codeNonce) : null;
    if (!rotate && previous && !isPast(row.codeExpiresAt)) {
      ensure(row.codeAttempts < config.HANDOVER_CODE_MAX_ATTEMPTS,
        ERROR_CODE.HANDOVER_CODE_LOCKED, '尝试次数已用完，请重新生成交接码');
      return { ...views.handover(row), code: previous };
    }
    if (rotate) allowed(row.startedAt, '请先开始交接');
    let nonce;
    let code;
    do {
      nonce = crypto.randomBytes(24).toString('hex');
      code = codeOf(id, nonce);
    } while (code === previous);
    const now = nowIso();
    handovers.update(id, { codeNonce: nonce, startedAt: row.startedAt || now, codeAttempts: 0,
      codeExpiresAt: addMinutesIso(config.HANDOVER_CODE_TTL_MINUTES), updatedAt: now });
    record({ entityType: 'HANDOVER', entityId: id, action: row.startedAt ? 'REGENERATE' : 'START',
      operatorId: actor.id, reason: row.startedAt ? '旧码已作废，重新生成交接码' : '现场核验后开始交接' });
    notifyUser(row.applicantId, { itemId: row.itemId, type: 'HANDOVER_STARTED',
      content: '请在实际收到并检查物品后，向发布者索取最新交接码。' });
    return { ...views.handover(load(id)), code };
  });
}

const startHandover = (actor, id) => issueCode(actor, id, false);
const regenerateCode = (actor, id) => issueCode(actor, id, true);

function complete(actor, row, item) {
  const now = nowIso();
  ensure(handovers.markRedeemed(row.id, actor.id, now) === 1, ERROR_CODE.HANDOVER_CODE_REDEEMED,
    '交接码已核销，请勿重复操作');
  record({ entityType: 'HANDOVER', entityId: row.id, action: 'REDEEM', operatorId: actor.id,
    reason: '寻找者确认实际收到物品，核销成功' });
  moveItem(item, 'RETURNED', actor, 'REDEEM_SUCCESS', '平台核销完成', { custodyConfirmed: 0 });
  moveClaim(getClaim(row.claimId), 'COMPLETED', actor, 'COMPLETE', '平台核销完成', { completedAt: now });
  const pending = appointments.findPending(item.id);
  if (pending) moveAppointment(pending, 'SUPERSEDED', actor, 'FINISH', '已按原预约交接', { respondedAt: now });
  let endedClaimCount = 0;
  for (const other of claims.listByItem(item.id)) {
    if (other.claimStatus !== 'SUSPENDED') continue;
    moveClaim(other, 'ENDED', actor, 'RETURNED', '物品已归还', { endReason: '物品已归还' });
    notifyUser(other.userId, { itemId: item.id, type: 'CLAIM_ENDED', content: '物品已归还，你的暂挂申请已结束。' });
    endedClaimCount += 1;
  }
  for (const id of [item.publisherId, actor.id]) {
    notifyUser(id, { itemId: item.id, type: 'HANDOVER_COMPLETED', content: '交接核销完成，物品已归还。' });
  }
  const result = views.handover(load(row.id));
  return { ...result, completedAt: result.redeemedAt, endedClaimCount };
}

function redeemHandover(actor, key, body) {
  const id = idOf(body.handoverId);
  valid(typeof key === 'string' && key.trim() && key.length <= config.maxIdempotencyKeyLength,
    '请提供有效的 Idempotency-Key，便于查询重复提交结果');
  valid(body.confirmedReceived === true, CLAIM_RECEIVE_CONFIRM);
  valid(typeof body.code === 'string' && new RegExp(`^[0-9]{${config.HANDOVER_CODE_LENGTH}}$`).test(body.code),
    `请输入 ${config.HANDOVER_CODE_LENGTH} 位数字交接码`);
  processDue();
  const outcome = transaction(() => {
    const row = load(id);
    // 必须先验归属，再查本人的历史结果。键和请求体冲突不会泄露其他单的结果。
    owner(actor.id === row.applicantId, '仅本次交接的认领人可以确认领取');
    const keyHash = digest('key', actor.id, key);
    const requestHash = digest('request', actor.id, id, body.code);
    const saved = idempotency.find(actor.id, keyHash);
    if (saved) {
      valid(saved.handoverId === id && saved.requestHash === requestHash, '同一幂等键不能对应不同的核销请求');
      return { code: saved.responseCode, message: saved.responseMessage, data: JSON.parse(saved.responseData) };
    }
    const item = ready(row);
    const finish = (code, message, data = null) => {
      idempotency.insert({ userId: actor.id, keyHash, requestHash, handoverId: id,
        responseCode: code, responseMessage: message, responseData: JSON.stringify(data), createdAt: nowIso() });
      return { code, message, data };
    };
    if (!row.codeNonce || isPast(row.codeExpiresAt)) {
      return finish(ERROR_CODE.HANDOVER_CODE_INVALID, '交接码未生成或已过期，请向发布者确认最新交接码');
    }
    if (row.codeAttempts >= config.HANDOVER_CODE_MAX_ATTEMPTS) {
      return finish(ERROR_CODE.HANDOVER_CODE_LOCKED, '尝试次数已用完，请联系发布者重新生成交接码');
    }
    if (!crypto.timingSafeEqual(Buffer.from(body.code), Buffer.from(codeOf(id, row.codeNonce)))) {
      const attempts = row.codeAttempts + 1;
      handovers.update(id, { codeAttempts: attempts, updatedAt: nowIso() });
      if (attempts >= config.HANDOVER_CODE_MAX_ATTEMPTS) {
        return finish(ERROR_CODE.HANDOVER_CODE_LOCKED, '尝试次数已用完，请联系发布者重新生成交接码');
      }
      return finish(ERROR_CODE.HANDOVER_CODE_INVALID, '交接码错误或已失效，请核对最新交接码');
    }
    return finish(ERROR_CODE.OK, 'ok', complete(actor, row, item));
  });
  // 错码次数和失败响应必须先提交。直接在事务中抛错会回滚计数，造成无限次尝试。
  if (outcome.code !== ERROR_CODE.OK) throw new AppError(outcome.code, outcome.message);
  return outcome.data;
}

module.exports = { startHandover, regenerateCode, getHandover, redeemHandover };
