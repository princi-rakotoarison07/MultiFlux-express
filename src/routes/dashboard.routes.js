const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middlewares/auth.middleware');
const dashboardController = require('../controllers/dashboard.controller');

router.get('/', requireAuth, dashboardController.getIndex);
router.get('/rapports', requireAuth, dashboardController.getRapports);
router.get('/rapports/ventes', requireAuth, dashboardController.exportRapportsVentes);
router.get('/rapports/depenses', requireAuth, dashboardController.exportRapportsDepenses);

module.exports = router;
