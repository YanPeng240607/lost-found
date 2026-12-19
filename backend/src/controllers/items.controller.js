const { idOf } = require('../utils/validate');
const itemsService = require('../services/items.service');
const claimsService = require('../services/claims.service');
const appointmentsService = require('../services/appointments.service');
const reportsService = require('../services/reports.service');
const { asyncHandler } = require('../utils/async-handler');

const hall = asyncHandler((req, res) => {
  res.ok(itemsService.listHall(req.query));
});

const campusMap = asyncHandler((req, res) => {
  res.ok(itemsService.listMapItems(req.query));
});

const mine = asyncHandler((req, res) => {
  res.ok(itemsService.listMyItems(req.user, req.query));
});

const detail = asyncHandler((req, res) => {
  res.ok(itemsService.getItemDetail(req.user, idOf(req.params.id)));
});

const create = asyncHandler((req, res) => {
  const item = itemsService.createItem(req.user, req.body || {});
  res.ok(item, { status: 201 });
});

const update = asyncHandler((req, res) => {
  const item = itemsService.updateItem(req.user, idOf(req.params.id), req.body || {});
  res.ok(item);
});

const resubmit = asyncHandler((req, res) => {
  res.ok(itemsService.resubmitItem(req.user, idOf(req.params.id)));
});

const close = asyncHandler((req, res) => {
  res.ok(itemsService.closeItem(req.user, idOf(req.params.id), req.body || {}));
});

const uploadImages = asyncHandler(async (req, res) => {
  res.ok(await itemsService.uploadItemImages(req.user, idOf(req.params.id), req.body || {}, req.file), { status: 201 });
});

const listClaims = asyncHandler((req, res) => {
  res.ok(claimsService.listItemClaims(req.user, idOf(req.params.id)));
});

const createClaim = asyncHandler((req, res) => {
  const claim = claimsService.createClaim(req.user, idOf(req.params.id), req.body || {});
  res.ok(claim, { status: 201 });
});

const listAppointments = asyncHandler((req, res) => {
  res.ok(appointmentsService.listAppointments(req.user, idOf(req.params.id)));
});

const proposeAppointment = asyncHandler((req, res) => {
  res.ok(appointmentsService.proposeAppointment(req.user, idOf(req.params.id), req.body || {}), { status: 201 });
});

const listReports = asyncHandler((req, res) => {
  res.ok(reportsService.listItemReports(req.user, idOf(req.params.id)));
});

module.exports = {
  hall,
  campusMap,
  mine,
  detail,
  create,
  update,
  resubmit,
  close,
  uploadImages,
  listClaims,
  createClaim,
  listAppointments,
  proposeAppointment,
  listReports
};
