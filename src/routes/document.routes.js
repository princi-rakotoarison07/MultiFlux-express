const express = require('express');
const router = express.Router();
const documentController = require('../controllers/document.controller');
const { requireAuth } = require('../middlewares/auth.middleware');

router.use(requireAuth);

// Listes
router.get('/proformas', documentController.getProformas);
router.get('/factures', documentController.getFactures);

// Création
router.get('/create', documentController.getCreateDocument);
router.post('/create', documentController.postCreateDocument);

// API endpoints (avant /:id)
router.get('/api/:id/preview-stock', documentController.apiPreviewStock);
router.get('/api/:id/solde', documentController.apiGetSolde);

// Actions sur document
router.post('/:id/convertir', documentController.postConvertir);
router.post('/:id/valider', documentController.postValider);
router.post('/:id/annuler', documentController.postAnnuler);
router.post('/:id/paiements', documentController.postPaiement);

// Détail (doit rester en dernier)
router.get('/:id', documentController.getDocumentDetail);

module.exports = router;
