const express = require('express');
const router = express.Router();
const articleController = require('../controllers/article.controller');
const { requireAuth } = require('../middlewares/auth.middleware');

// Protection de toutes les routes catalogue
router.use(requireAuth);

// Routes Articles
router.get('/articles', articleController.getArticles);
router.get('/articles/create', articleController.getCreateArticle);
router.post('/articles/create', articleController.postCreateArticle);
router.get('/articles/edit/:id', articleController.getEditArticle);
router.post('/articles/edit/:id', articleController.postEditArticle);
router.post('/articles/delete/:id', articleController.deleteArticle);

// Détail Article (Tarifs et Nomenclature)
router.get('/articles/:id', articleController.getArticleDetails);

// Tarifs
router.post('/articles/:id/tarifs', articleController.postTarif);
router.get('/api/articles/:id/tarif-actif', articleController.apiGetTarifActif);

// Composants (BOM)
router.get('/api/articles/:id/composants', articleController.apiGetComposants);
router.post('/api/articles/:id/composants', articleController.apiPostComposant);
router.delete('/api/articles/:id/composants/:id_composant', articleController.apiDeleteComposant);

module.exports = router;
