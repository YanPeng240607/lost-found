const { Router } = require('express');
const controller = require('../controllers/claims.controller');
const { requireStudent } = require('../middlewares/auth');

const router = Router();

router.get('/mine', requireStudent, controller.mine);
router.patch('/:id', requireStudent, controller.supplement);
router.post('/:id/request-supplement', requireStudent, controller.requestSupplement);
router.post('/:id/approve', requireStudent, controller.approve);
router.post('/:id/reject', requireStudent, controller.reject);
router.post('/:id/appeal', requireStudent, controller.appeal);
router.post('/:id/cancel', requireStudent, controller.cancel);

module.exports = router;
