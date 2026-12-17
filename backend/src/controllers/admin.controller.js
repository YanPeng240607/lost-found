const { idOf } = require('../utils/validate');
const adminService = require('../services/admin.service');
const { asyncHandler } = require('../utils/async-handler');

const id = (req) => idOf(req.params.id);

const listItems = asyncHandler((req, res) => res.ok(adminService.listItems(req.user, req.query)));
const getItem = asyncHandler((req, res) => res.ok(adminService.getItemAudit(req.user, id(req))));
const approve = asyncHandler((req, res) => res.ok(adminService.approveItem(req.user, id(req))));
const sendBack = asyncHandler((req, res) => res.ok(adminService.sendBackItem(req.user, id(req), req.body || {})));
const takedown = asyncHandler((req, res) => res.ok(adminService.takedownItem(req.user, id(req), req.body || {})));
const closeAbnormal = asyncHandler((req, res) =>
  res.ok(adminService.closeAbnormalItem(req.user, id(req), req.body || {}))
);
const unfreeze = asyncHandler((req, res) => res.ok(adminService.unfreezeItem(req.user, id(req), req.body || {})));
const correct = asyncHandler((req, res) => res.ok(adminService.correctItem(req.user, id(req), req.body || {})));
const itemLogs = asyncHandler((req, res) => {
  res.ok(adminService.itemLogs(req.user, id(req)));
});

const listClaims = asyncHandler((req, res) => res.ok(adminService.listClaims(req.user, req.query)));
const reviewClaim = asyncHandler((req, res) =>
  res.ok(adminService.reviewClaim(req.user, id(req), req.body || {}))
);

const listReports = asyncHandler((req, res) => res.ok(adminService.listReports(req.user, req.query)));
const handleReport = asyncHandler((req, res) =>
  res.ok(adminService.handleReport(req.user, id(req), req.body || {}))
);

const listLogs = asyncHandler((req, res) => res.ok(adminService.listLogs(req.user, req.query)));
const listUsers = asyncHandler((req, res) => res.ok(adminService.listUsers(req.user, req.query)));

module.exports = {
  listItems,
  getItem,
  approve,
  sendBack,
  takedown,
  closeAbnormal,
  correct,
  unfreeze,
  itemLogs,
  listClaims,
  reviewClaim,
  listReports,
  handleReport,
  listLogs,
  listUsers
};
