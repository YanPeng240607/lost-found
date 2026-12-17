const { idOf } = require('../utils/validate');
const appointmentsService = require('../services/appointments.service');
const { asyncHandler } = require('../utils/async-handler');

const accept = asyncHandler((req, res) => {
  res.ok(appointmentsService.acceptAppointment(req.user, idOf(req.params.id)));
});

const reschedule = asyncHandler((req, res) => {
  res.ok(
    appointmentsService.rescheduleAppointment(
      req.user,
      idOf(req.params.id),
      req.body || {}
    )
  );
});

const cancel = asyncHandler((req, res) => {
  res.ok(
    appointmentsService.cancelAppointment(req.user, idOf(req.params.id), req.body || {})
  );
});

const abandon = asyncHandler((req, res) => {
  res.ok(
    appointmentsService.abandonClaim(req.user, idOf(req.params.id), req.body || {})
  );
});

module.exports = { accept, reschedule, cancel, abandon };
