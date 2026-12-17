const { Router } = require('express');
const controller = require('../controllers/auth.controller');
const { requireLogin } = require('../middlewares/auth');

const router = Router();

router.post('/register', controller.register);
router.post('/login', controller.login);
router.post('/logout', requireLogin, controller.logout);
router.get('/me', requireLogin, controller.me);

module.exports = router;
