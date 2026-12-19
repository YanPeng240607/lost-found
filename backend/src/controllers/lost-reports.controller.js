const reports = require('../services/lost-reports.service');
const { idOf } = require('../utils/validate');
const { asyncHandler } = require('../utils/async-handler');

const list = asyncHandler((req, res) => res.ok(reports.listMine(req.user, req.query)));
const detail = asyncHandler((req, res) => res.ok(reports.detail(req.user, idOf(req.params.id))));
const create = asyncHandler((req, res) => res.ok(reports.create(req.user, req.body ?? {}), { status: 201 }));
const edit = asyncHandler((req, res) => res.ok(reports.edit(req.user, idOf(req.params.id), req.body ?? {})));
const close = asyncHandler((req, res) => res.ok(reports.close(req.user, idOf(req.params.id))));
const reopen = asyncHandler((req, res) => res.ok(reports.reopen(req.user, idOf(req.params.id))));

module.exports = { list, detail, create, edit, close, reopen };
