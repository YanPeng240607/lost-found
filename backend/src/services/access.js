const items = require('../repos/items.repo');
const claims = require('../repos/claims.repo');
const appointments = require('../repos/appointments.repo');
const handovers = require('../repos/handovers.repo');
const reports = require('../repos/reports.repo');
const { ROLE, PUBLIC_STATES } = require('../constants/status');
const { ERROR_CODE } = require('../constants/error-code');
const { ensure, found, owner } = require('../utils/validate');

function required(repo, label) {
  return (id) => {
    const row = repo.findById(id);
    found(row, label + '不存在');
    return row;
  };
}
const getItem = required(items, '物品');
const getClaim = required(claims, '认领申请');
const getAppointment = required(appointments, '预约');
const getHandover = required(handovers, '交接单');
const getReport = required(reports, '举报记录');

function publisher(actor, item) {
  owner(actor.id === item.publisherId, '只有本物品发布者能执行该操作');
}
function party(actor, row) {
  return actor.id === row.publisherId || actor.id === row.applicantId;
}
function canView(actor, item, myClaim) {
  return PUBLIC_STATES.includes(item.itemStatus) || actor?.role === ROLE.ADMIN ||
    actor?.id === item.publisherId || ['SELECTED', 'COMPLETED'].includes(myClaim?.claimStatus);
}
function notDisputed(handover) {
  ensure(!handover?.disputedAt, ERROR_CODE.CUSTODY_UNCERTAIN, '交接存在未决争议，请等待管理员核查');
}

module.exports = { getItem, getClaim, getAppointment, getHandover, getReport, publisher, party, canView, notDisputed };
