const { Router } = require('express');
const controller = require('../controllers/reports.controller');
const { requireStudent } = require('../middlewares/auth');

const router = Router();

router.post('/', requireStudent, controller.create);
router.post('/:id/statement', requireStudent, controller.statement);

module.exports = router;
