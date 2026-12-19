const { idOf } = require('../utils/validate');
const notificationsService = require('../services/notifications.service');
const { processDue } = require('../services/appointments.service');
const { asyncHandler } = require('../utils/async-handler');

const list = asyncHandler((req, res) => {
  processDue();
  res.ok(notificationsService.listMine(req.user, req.query));
});

const markRead = asyncHandler((req, res) => {
  res.ok(notificationsService.markRead(req.user, idOf(req.params.id)));
});

const markAllRead = asyncHandler((req, res) => {
  res.ok(notificationsService.markAllRead(req.user));
});

module.exports = { list, markRead, markAllRead };
