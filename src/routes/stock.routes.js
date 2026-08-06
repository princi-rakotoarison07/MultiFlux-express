const express = require('express');
const router = express.Router();
const stockController = require('../controllers/stock.controller');
const { requireAuth, requireAdmin } = require('../middlewares/auth.middleware');

router.use(requireAuth);

// Niveaux de stock
router.get('/niveaux', stockController.getNiveauxStock);
router.post('/seuil', requireAdmin, stockController.postUpdateSeuil);

// Mouvements
router.get('/mouvements', stockController.getMouvements);
router.get('/api/mouvements', stockController.apiGetMouvements);

// Ajustement Manuel
router.post('/ajustement', requireAdmin, stockController.postAjustementStock);

// Redirection /stock vers /stock/niveaux
router.get('/', (req, res) => res.redirect('/stock/niveaux'));

module.exports = router;
