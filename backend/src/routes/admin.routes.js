const { Router } = require('express');
const controller = require('../controllers/admin.controller');
const { requireAdmin } = require('../middlewares/auth');

const router = Router();

router.use(requireAdmin);

router.get('/items', controller.listItems);
router.get('/items/:id', controller.getItem);
router.post('/items/:id/approve', controller.approve);
router.post('/items/:id/send-back', controller.sendBack);
router.post('/items/:id/takedown', controller.takedown);
router.post('/items/:id/close-abnormal', controller.closeAbnormal);
router.post('/items/:id/correct', controller.correct);
router.post('/items/:id/unfreeze', controller.unfreeze);
router.get('/items/:id/logs', controller.itemLogs);

router.get('/claims', controller.listClaims);
router.post('/claims/:id/review', controller.reviewClaim);

router.get('/reports', controller.listReports);
router.post('/reports/:id/handle', controller.handleReport);

router.get('/logs', controller.listLogs);
router.get('/users', controller.listUsers);

module.exports = router;
