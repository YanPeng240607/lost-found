const { Router } = require('express');
const controller = require('../controllers/handovers.controller');
const { requireLogin, requireStudent } = require('../middlewares/auth');

const router = Router();

router.post('/redeem', requireStudent, controller.redeem);
router.get('/:id', requireLogin, controller.detail);
router.post('/:id/start', requireStudent, controller.start);
router.post('/:id/code', requireStudent, controller.regenerate);

module.exports = router;
