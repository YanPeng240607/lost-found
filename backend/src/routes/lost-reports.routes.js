const { Router } = require('express');
const controller = require('../controllers/lost-reports.controller');
const { requireStudent } = require('../middlewares/auth');

const router = Router();
router.use(requireStudent);
router.get('/', controller.list);
router.get('/:id', controller.detail);
router.post('/', controller.create);
router.patch('/:id', controller.edit);
router.post('/:id/close', controller.close);
router.delete('/:id', controller.close);
router.post('/:id/reopen', controller.reopen);

module.exports = router;
