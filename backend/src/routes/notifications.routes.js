const { Router } = require('express');
const controller = require('../controllers/notifications.controller');
const { requireLogin } = require('../middlewares/auth');

const router = Router();

router.get('/', requireLogin, controller.list);
router.post('/read-all', requireLogin, controller.markAllRead);
router.post('/:id/read', requireLogin, controller.markRead);

module.exports = router;
