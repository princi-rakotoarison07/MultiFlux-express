const express = require('express');
const router = express.Router();
const profileController = require('../controllers/profile.controller');
const { requireAuth } = require('../middlewares/auth.middleware');

router.use(requireAuth);

router.get('/', profileController.getProfile);
router.post('/password', profileController.postChangePassword);

module.exports = router;
