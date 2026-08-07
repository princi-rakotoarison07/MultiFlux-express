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

// Édition
router.get('/:id/edit', documentController.getEditDocument);
router.post('/:id/edit', documentController.postEditDocument);

// API endpoints (avant /:id)
router.get('/api/:id/preview-stock', documentController.apiPreviewStock);
router.get('/api/:id/solde', documentController.apiGetSolde);

// Exports
const exportController = require('../controllers/export.controller');
router.get('/export/excel', exportController.exportListeExcel);
router.get('/:id/export/pdf', exportController.exportDocumentPdf);
router.get('/:id/export/excel', exportController.exportDocumentExcel);

// Actions sur document
router.post('/:id/convertir', documentController.postConvertir);
router.post('/:id/valider', documentController.postValider);
router.post('/:id/annuler', documentController.postAnnuler);
router.post('/:id/paiements', documentController.postPaiement);

// Détail (doit rester en dernier)
router.get('/:id', documentController.getDocumentDetail);

module.exports = router;
