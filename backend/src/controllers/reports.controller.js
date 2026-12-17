const { idOf } = require('../utils/validate');
const reportsService = require('../services/reports.service');
const { asyncHandler } = require('../utils/async-handler');

const create = asyncHandler((req, res) => {
  res.ok(reportsService.createReport(req.user, req.body || {}), { status: 201 });
});

const statement = asyncHandler((req, res) => {
  res.ok(reportsService.addStatement(req.user, idOf(req.params.id), req.body || {}), { status: 201 });
});

module.exports = { create, statement };
