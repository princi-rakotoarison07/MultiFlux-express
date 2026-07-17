const express = require('express');
const router = express.Router();

// Simple middleware to protect routes
const requireAuth = (req, res, next) => {
    if (!req.session.user) {
        req.flash('error_msg', 'Veuillez vous connecter pour accéder à cette page.');
        return res.redirect('/auth/login');
    }
    next();
};

const dashboardController = require('../controllers/dashboard.controller');

router.get('/', requireAuth, dashboardController.getIndex);

module.exports = router;
