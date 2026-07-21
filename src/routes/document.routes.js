const express = require('express');
const router = express.Router();
const documentController = require('../controllers/document.controller');
const { requireAuth, requireAdmin } = require('../middlewares/auth.middleware');

router.use(requireAuth);

// Lister et Créer
router.get('/', documentController.getDocuments);
router.get('/create', documentController.getCreateDocument);
router.post('/create', documentController.postCreateDocument); // JSON API via fetch

// Fiche détaillée
router.get('/:id', documentController.getDocumentDetail);

// Cycle de vie Facture
router.post('/:id/convertir', documentController.postConvertirFacture);
router.post('/:id/valider', documentController.postValiderFacture); // Réservé admin ou vérifié dans le controller selon les règles

// Paiements
router.post('/:id/paiements', documentController.postAddPaiement);

module.exports = router;
