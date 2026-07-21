const express = require('express');
const router = express.Router();
const depenseController = require('../controllers/depense.controller');
const { requireAuth, requireAdmin } = require('../middlewares/auth.middleware');

router.use(requireAuth);

router.get('/', depenseController.getDepenses);
router.post('/create', depenseController.postCreateDepense);
router.post('/delete/:id', requireAdmin, depenseController.deleteDepense);

module.exports = router;
