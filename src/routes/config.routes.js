const express = require('express');
const router = express.Router();
const configController = require('../controllers/config.controller');
const { requireAdmin } = require('../middlewares/auth.middleware');

// Protection de toutes les routes de configuration
router.use(requireAdmin);

// Routes Utilisateurs
router.get('/users', configController.getUsers);
router.get('/users/create', configController.getCreateUser);
router.post('/users/create', configController.postCreateUser);
router.get('/users/edit/:id', configController.getEditUser);
router.post('/users/edit/:id', configController.postEditUser);
router.post('/users/delete/:id', configController.deleteUser);

// Routes Rôles
router.get('/roles', configController.getRoles);
router.get('/roles/create', configController.getCreateRole);
router.post('/roles/create', configController.postCreateRole);
router.get('/roles/edit/:id', configController.getEditRole);
router.post('/roles/edit/:id', configController.postEditRole);
router.post('/roles/delete/:id', configController.deleteRole);
const genericCrudController = require('../controllers/genericCrud.controller');

// Routes génériques JSON
router.get('/:entity', genericCrudController.getList);
router.get('/:entity/create', genericCrudController.getCreate);
router.post('/:entity/create', genericCrudController.postCreate);
router.get('/:entity/edit/:id', genericCrudController.getEdit);
router.post('/:entity/edit/:id', genericCrudController.postEdit);
router.post('/:entity/delete/:id', genericCrudController.postDelete);

module.exports = router;
