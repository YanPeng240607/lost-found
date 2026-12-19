const config = require('../config/app.config');
const { transaction } = require('../db/database');
const { ROLE } = require('../constants/status');
const { ERROR_CODE } = require('../constants/error-code');
const appointments = require('../repos/appointments.repo');
const claims = require('../repos/claims.repo');
const handovers = require('../repos/handovers.repo');
const { getItem, getAppointment, publisher, party, notDisputed } = require('./access');
const { moveAppointment, moveItem, voidHandover } = require('./state-machine');
const { cancelClaim } = require('./claims.service');
const { notifyUser } = require('./notifications.service');
const { record } = require('./operation-log.service');
const { allowed, ensure, text, reason, owner, valid } = require('../utils/validate');
const { nowIso, addMinutesIso, isPast, localTime, utcInstant } = require('../utils/time');
const views = require('./views');

function fields(body) {
  const startAt = utcInstant(body.startAt);
  const endAt = utcInstant(body.endAt);
  valid(startAt && endAt && endAt > startAt && !isPast(endAt) &&
    localTime(startAt).slice(0, 10) === localTime(endAt).slice(0, 10),
    '请选择同一天内有效且尚未结束的时间段，并注明时区');
  return { startAt, endAt, place: text(body.place, '校内公共地点', config.APPOINTMENT_PLACE_MAX),
    note: text(body.note, '备注', config.APPOINTMENT_NOTE_MAX, false) || null };
}

function notifyOther(row, actor, type, content) {
  const target = actor.id === row.publisherId ? row.applicantId : row.publisherId;
  notifyUser(target, { itemId: row.itemId, type, content });
}

// 请求前与定时扫描共用。只让提案失效、提醒双方，绝不代替交接核销。
// 已经开始的交接可能实际交了物，不能因预约过点就让仍在核销的码失效。
function processExpired(now) {
  const cutoff = addMinutesIso(-config.APPOINTMENT_REPLY_HOURS * 60, now);
  if (!appointments.due(now, cutoff).length) return;
  transaction(() => {
    for (const row of appointments.due(now, cutoff)) {
      const pending = row.appointmentStatus === 'PENDING_REPLY';
      const current = handovers.findByItem(row.itemId);
      const inProgress = current?.startedAt || current?.disputedAt;
      const content = pending ? '本次预约提案已超时，认领仍然保留，请重新协商。'
        : inProgress ? '预约时间已过，请核对交接结果。已交物却不能确认时请提交交接异常。'
          : '预约时间已过且尚未交接，可重新预约或取消认领。';
      if (pending || !inProgress) {
        moveAppointment(row, 'EXPIRED', null, 'EXPIRE', content, { remindedAt: now, respondedAt: now });
        if (!pending) voidHandover(row.itemId, null, '未开始交接的预约到期');
      } else {
        appointments.update(row.id, { remindedAt: now, updatedAt: now });
      }
      for (const id of [row.publisherId, row.applicantId]) {
        notifyUser(id, { itemId: row.itemId, type: pending ? 'REPLY_EXPIRED' : 'MEETING_OVERDUE', content });
      }
    }
  });
}

function processDue(referenceTime) {
  const now = referenceTime ?? nowIso();
  processExpired(now);
  const windowEnd = addMinutesIso(config.APPOINTMENT_PRE_REMIND_MINUTES, now);
  if (!appointments.dueForPreReminder(now, windowEnd).length) return;
  transaction(() => {
    const checkedAt = referenceTime ?? nowIso();
    const checkedWindowEnd = addMinutesIso(config.APPOINTMENT_PRE_REMIND_MINUTES, checkedAt);
    for (const row of appointments.dueForPreReminder(checkedAt, checkedWindowEnd)) {
      const content = `「${row.itemTitle}」即将交接。时间：${localTime(row.startAt)}，地点：${row.place}。`;
      for (const id of [row.publisherId, row.applicantId]) {
        notifyUser(id, { itemId: row.itemId, appointmentId: row.id, type: 'MEETING_SOON', content });
      }
      appointments.update(row.id, { preRemindedAt: checkedAt });
    }
  });
}

function listAppointments(actor, itemId) {
  const item = getItem(itemId);
  const privileged = actor.role === ROLE.ADMIN || actor.id === item.publisherId;
  if (!privileged) {
    const claim = claims.findByItemAndUser(itemId, actor.id);
    owner(['SELECTED', 'COMPLETED'].includes(claim?.claimStatus), '只有预约双方和管理员可查看预约');
  }
  processDue();
  return appointments.listByItem(itemId, privileged ? null : actor.id).map(views.appointment);
}

function checkCurrent(actor, row) {
  owner(party(actor, row), '只有本次预约双方可以操作');
  const item = getItem(row.itemId);
  notDisputed(handovers.findByItem(row.itemId));
  allowed(['CLAIMING', 'PENDING_HANDOVER'].includes(item.itemStatus) &&
    claims.findSelectedByItem(row.itemId)?.id === row.claimId, '本次认领已结束');
  return item;
}

function insertProposal(actor, itemId, claimId, body, replacesAppointmentId = null) {
  const now = nowIso();
  const id = appointments.insert({ itemId, claimId, proposerId: actor.id, ...fields(body),
    appointmentStatus: 'PENDING_REPLY', replacesAppointmentId, createdAt: now, updatedAt: now });
  const row = getAppointment(id);
  record({ entityType: 'APPOINTMENT', entityId: id, action: replacesAppointmentId ? 'RESCHEDULE' : 'CREATE',
    operatorId: actor.id, toStatus: 'PENDING_REPLY', reason: '等待对方确认预约方案' });
  notifyOther(row, actor, 'APPOINTMENT_PROPOSED', replacesAppointmentId ?
    '收到改约提案，请在预约页查看并回复。' : '收到新的交接预约，请查看并回复。');
  return views.appointment(row);
}

function proposeAppointment(actor, itemId, body) {
  processDue();
  return transaction(() => {
    const item = getItem(itemId);
    publisher(actor, item);
    notDisputed(handovers.findByItem(itemId));
    const selected = claims.findSelectedByItem(itemId);
    allowed(selected && ['CLAIMING', 'PENDING_HANDOVER'].includes(item.itemStatus), '须先选定一名认领人');
    ensure(!appointments.findPending(itemId), ERROR_CODE.PENDING_APPOINTMENT_EXISTS, '已有待回复方案，请等待回复或提出改约');
    allowed(!appointments.findConfirmed(itemId), '已有生效预约，请从原预约提出改约');
    return insertProposal(actor, itemId, selected.id, body);
  });
}

function rescheduleAppointment(actor, id, body) {
  processDue();
  return transaction(() => {
    const original = getAppointment(id);
    const item = checkCurrent(actor, original);
    allowed(['PENDING_REPLY', 'CONFIRMED'].includes(original.appointmentStatus), '原预约已失效，请刷新');
    ensure(!handovers.findByItem(item.id)?.startedAt, ERROR_CODE.CUSTODY_UNCERTAIN,
      '现场交接已开始，请先核对结果，不能通过改约替换现场记录');
    const other = appointments.findPending(item.id);
    ensure(!other || other.id === id, ERROR_CODE.PENDING_APPOINTMENT_EXISTS, '已有待回复的改约，请先处理它');
    // 未生效的提案可被替换，已生效的时间地点在对方接受之前仍保留。
    if (original.appointmentStatus === 'PENDING_REPLY') {
      moveAppointment(original, 'SUPERSEDED', actor, 'REPLACE_PROPOSAL', '已提出新方案', { respondedAt: nowIso() });
    }
    return insertProposal(actor, item.id, original.claimId, body, id);
  });
}

function acceptAppointment(actor, id) {
  processExpired(nowIso());
  return transaction(() => {
    const row = getAppointment(id);
    const item = checkCurrent(actor, row);
    owner(row.proposerId !== actor.id, '不能接受自己提出的方案，请由对方确认');
    allowed(row.appointmentStatus === 'PENDING_REPLY', '当前方案已失效或已处理');
    const old = appointments.findConfirmed(item.id);
    if (old) {
      ensure(!handovers.findByItem(item.id)?.startedAt, ERROR_CODE.CUSTODY_UNCERTAIN,
        '现场交接已开始，请先核对结果，不能用改约替换现场记录');
      moveAppointment(old, 'SUPERSEDED', actor, 'REPLACED', '双方接受新方案');
      voidHandover(item.id, actor, '已确认改约，旧交接单作废');
    }
    const now = nowIso();
    moveAppointment(row, 'CONFIRMED', actor, 'ACCEPT', '对方接受预约', { respondedAt: now });
    if (item.itemStatus === 'CLAIMING') {
      moveItem(item, 'PENDING_HANDOVER', actor, 'ACCEPT_APPOINTMENT', '预约生效，等待当面交接');
    }
    const handoverId = handovers.insert({ itemId: item.id, claimId: row.claimId, appointmentId: id,
      createdAt: now, updatedAt: now });
    record({ entityType: 'HANDOVER', entityId: handoverId, action: 'CREATE', operatorId: actor.id,
      reason: '双方确认预约，创建交接单' });
    notifyOther(row, actor, 'APPOINTMENT_CONFIRMED', '交接预约已确认，请按约见面并当面核验。');
    return views.appointment(getAppointment(id));
  });
}

function cancelAppointment(actor, id, body) {
  processExpired(nowIso());
  return transaction(() => {
    const row = getAppointment(id);
    owner(party(actor, row), '只有本次预约双方可以操作');
    if (row.appointmentStatus === 'CANCELLED') return views.appointment(row);
    const item = checkCurrent(actor, row);
    allowed(['PENDING_REPLY', 'CONFIRMED'].includes(row.appointmentStatus), '只能取消待回复或已生效的预约');
    const note = reason(body.reason, '取消原因', config.APPOINTMENT_REASON_MAX);
    if (row.appointmentStatus === 'CONFIRMED') {
      const handover = handovers.findByItem(item.id);
      ensure(!handover?.startedAt || (actor.id === item.publisherId && body.custodyConfirmed === true &&
        item.custodyConfirmed), ERROR_CODE.CUSTODY_UNCERTAIN, '交接已开始，须先由发布者确认物品仍在手中');
      voidHandover(item.id, actor, '预约已取消');
      moveItem(item, 'CLAIMING', actor, 'CANCEL_APPOINTMENT', '已取消预约，保留选定申请');
    }
    moveAppointment(row, 'CANCELLED', actor, 'CANCEL', note, { cancelReason: note, respondedAt: nowIso() });
    notifyOther(row, actor, 'APPOINTMENT_CANCELLED', '对方取消了预约。' + note);
    return views.appointment(getAppointment(id));
  });
}

function abandonClaim(actor, id, body) {
  processExpired(nowIso());
  return transaction(() => {
    const row = getAppointment(id);
    owner(actor.id === row.applicantId, '只能由被选定的申请人放弃认领');
    if (row.appointmentStatus === 'CANCELLED' && claims.findById(row.claimId)?.claimStatus === 'ENDED') {
      return views.appointment(row);
    }
    checkCurrent(actor, row);
    allowed(['PENDING_REPLY', 'CONFIRMED', 'EXPIRED'].includes(row.appointmentStatus), '请使用当前预约放弃认领');
    if (row.appointmentStatus === 'EXPIRED') {
      allowed(!appointments.findPending(row.itemId) && !appointments.findConfirmed(row.itemId),
        '已有新预约，请从最新方案操作');
    }
    cancelClaim(actor, row.claimId, body);
    return views.appointment(getAppointment(id));
  });
}

module.exports = { proposeAppointment, listAppointments, acceptAppointment, rescheduleAppointment,
  cancelAppointment, abandonClaim, processDue };
