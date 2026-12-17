const { Router } = require('express');
const controller = require('../controllers/appointments.controller');
const { requireStudent } = require('../middlewares/auth');

const router = Router();

router.post('/:id/accept', requireStudent, controller.accept);
router.post('/:id/reschedule', requireStudent, controller.reschedule);
router.post('/:id/cancel', requireStudent, controller.cancel);
router.post('/:id/abandon', requireStudent, controller.abandon);

module.exports = router;
