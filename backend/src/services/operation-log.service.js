// 操作记录：每次状态变更追加一条，禁止更新与删除（表级触发器兜底）
const logsRepo = require('../repos/logs.repo');
const { nowIso } = require('../utils/time');

function record({ entityType, entityId, action, fromStatus = null, toStatus = null, operatorId = null, reason = null, detail = null }) {
  logsRepo.insert({
    entityType,
    entityId,
    action,
    fromStatus,
    toStatus,
    operatorId,
    reason,
    detail,
    createdAt: nowIso()
  });
}

module.exports = { record };
