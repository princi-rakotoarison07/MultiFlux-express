const express = require('express');
const router = express.Router();
const clientController = require('../controllers/client.controller');
const { requireAuth } = require('../middlewares/auth.middleware');

router.use(requireAuth);

// CRUD Clients
router.get('/', clientController.getClients);
router.get('/create', clientController.getCreateClient);
router.post('/create', clientController.postCreateClient);
router.get('/edit/:id', clientController.getEditClient);
router.post('/edit/:id', clientController.postEditClient);
router.post('/delete/:id', clientController.deleteClient);

// API (must be before /:id to avoid matching 'api' as an id)
router.get('/api/search', clientController.apiSearchClients);
router.get('/api/:id/solde', clientController.apiGetSolde);

// Fiche détaillée
router.get('/:id', clientController.getClientDetail);

module.exports = router;
