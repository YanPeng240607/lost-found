const { Router } = require('express');
const authRoutes = require('./auth.routes');
const itemsRoutes = require('./items.routes');
const claimsRoutes = require('./claims.routes');
const appointmentsRoutes = require('./appointments.routes');
const handoversRoutes = require('./handovers.routes');
const reportsRoutes = require('./reports.routes');
const notificationsRoutes = require('./notifications.routes');
const adminRoutes = require('./admin.routes');
const lostReportsRoutes = require('./lost-reports.routes');
const { campusMap } = require('../controllers/items.controller');

const router = Router();

router.get('/health', (req, res) => {
  res.ok({ status: 'up' });
});

router.use('/auth', authRoutes);
router.use('/items', itemsRoutes);
router.get('/map/items', campusMap);
router.use('/lost-reports', lostReportsRoutes);
router.use('/claims', claimsRoutes);
router.use('/appointments', appointmentsRoutes);
router.use('/handovers', handoversRoutes);
router.use('/reports', reportsRoutes);
router.use('/notifications', notificationsRoutes);
router.use('/admin', adminRoutes);

module.exports = router;
