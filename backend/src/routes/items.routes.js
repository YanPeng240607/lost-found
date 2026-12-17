const { imageUpload } = require('../middlewares/upload');
const { Router } = require('express');
const controller = require('../controllers/items.controller');
const { requireLogin, requireStudent } = require('../middlewares/auth');

const router = Router();

router.get('/', controller.hall);
router.post('/', requireStudent, controller.create);
router.get('/mine', requireStudent, controller.mine);
router.get('/:id', controller.detail);
router.patch('/:id', requireStudent, controller.update);
router.post('/:id/resubmit', requireStudent, controller.resubmit);
router.post('/:id/close', requireStudent, controller.close);
router.post('/:id/images', requireStudent, imageUpload, controller.uploadImages);
router.get('/:id/claims', requireLogin, controller.listClaims);
router.post('/:id/claims', requireStudent, controller.createClaim);
router.get('/:id/appointments', requireLogin, controller.listAppointments);
router.post('/:id/appointments', requireStudent, controller.proposeAppointment);
router.get('/:id/reports', requireLogin, controller.listReports);

module.exports = router;
