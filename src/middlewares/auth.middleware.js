const requireAuth = (req, res, next) => {
    if (!req.session.user) {
        req.flash('error_msg', 'Veuillez vous connecter pour accéder à cette page.');
        return res.redirect('/auth/login');
    }
    next();
};

const requireAdmin = (req, res, next) => {
    console.log('[requireAdmin] session.user:', JSON.stringify(req.session.user));
    if (!req.session.user) {
        req.flash('error_msg', 'Veuillez vous connecter.');
        return res.redirect('/auth/login');
    }
    if (req.session.user.roleCode !== 'ADMIN') {
        console.log('[requireAdmin] Accès refusé, roleCode:', req.session.user.roleCode);
        req.flash('error_msg', 'Accès refusé. Vous devez être administrateur.');
        return res.redirect('/dashboard');
    }
    next();
};

module.exports = {
    requireAuth,
    requireAdmin
};
