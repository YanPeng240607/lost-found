// 状态变更与日志必须在同一个业务事务中调用。没有列出的边一律拒绝。
const items = require('../repos/items.repo');
const claims = require('../repos/claims.repo');
const appointments = require('../repos/appointments.repo');
const handovers = require('../repos/handovers.repo');
const { allowed } = require('../utils/validate');
const { nowIso } = require('../utils/time');
const { record } = require('./operation-log.service');

const itemEdges = {
  PENDING_AUDIT: ['AVAILABLE', 'SENT_BACK'],
  SENT_BACK: ['PENDING_AUDIT'],
  AVAILABLE: ['CLAIMING', 'CLOSED'],
  CLAIMING: ['PENDING_HANDOVER', 'AVAILABLE', 'CLOSED', 'CLOSED_ABNORMAL'],
  PENDING_HANDOVER: ['CLAIMING', 'RETURNED', 'CLOSED', 'CLOSED_ABNORMAL']
};
const claimEdges = {
  PENDING_VERIFY: ['PENDING_SUPPLEMENT', 'SELECTED', 'REJECTED', 'SUSPENDED', 'ENDED'],
  PENDING_SUPPLEMENT: ['PENDING_VERIFY', 'REJECTED', 'SUSPENDED', 'ENDED'],
  SELECTED: ['COMPLETED', 'ENDED'],
  SUSPENDED: ['PENDING_VERIFY', 'ENDED'],
  REJECTED: ['UNDER_REVIEW', 'ENDED'],
  UNDER_REVIEW: ['REJECTED', 'PENDING_VERIFY']
};
const appointmentEdges = {
  PENDING_REPLY: ['CONFIRMED', 'SUPERSEDED', 'CANCELLED', 'EXPIRED'],
  CONFIRMED: ['SUPERSEDED', 'CANCELLED', 'EXPIRED']
};

function transition(repo, type, field, edges) {
  return function change(row, target, actor, action, reason, extra = {}) {
    const from = row[field];
    allowed(edges[from]?.includes(target), '状态已变化，当前不能执行此操作，请刷新后查看');
    repo.update(row.id, { ...extra, [field]: target, updatedAt: nowIso() });
    record({ entityType: type, entityId: row.id, fromStatus: from, toStatus: target,
      operatorId: actor?.id, action, reason });
  };
}
const moveItem = transition(items, 'ITEM', 'itemStatus', itemEdges);
const moveClaim = transition(claims, 'CLAIM', 'claimStatus', claimEdges);
const moveAppointment = transition(appointments, 'APPOINTMENT', 'appointmentStatus', appointmentEdges);

function voidHandover(itemId, actor, reason) {
  const current = handovers.findByItem(itemId);
  if (!current) return;
  allowed(!current.redeemedAt, '已完成的交接不能作废');
  const now = nowIso();
  handovers.update(current.id, { voidedAt: now, codeNonce: null, updatedAt: now });
  record({ entityType: 'HANDOVER', entityId: current.id, action: 'VOID',
    operatorId: actor?.id, reason });
}

function cancelAppointments(itemId, actor, reason) {
  for (const row of [appointments.findPending(itemId), appointments.findConfirmed(itemId)]) {
    if (row) moveAppointment(row, 'CANCELLED', actor, 'CANCEL', reason,
      { cancelReason: reason, respondedAt: nowIso() });
  }
  voidHandover(itemId, actor, reason);
}

module.exports = { moveItem, moveClaim, moveAppointment, voidHandover, cancelAppointments };
