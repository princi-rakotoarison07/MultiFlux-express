const express = require('express');
const router = express.Router();
const { requireAuth } = require('../middlewares/auth.middleware');
const dashboardController = require('../controllers/dashboard.controller');

router.get('/', requireAuth, dashboardController.getIndex);

module.exports = router;
