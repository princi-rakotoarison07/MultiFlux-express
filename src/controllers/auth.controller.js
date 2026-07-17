const bcrypt = require('bcryptjs');
const UserModel = require('../models/User.model');

exports.getLogin = (req, res) => {
    if (req.session.user) {
        return res.redirect('/dashboard');
    }
    res.render('auth/login');
};

exports.postLogin = async (req, res) => {
    const { email, password } = req.body;

    try {
        const user = await UserModel.findByEmail(email);

        if (!user) {
            req.flash('error_msg', 'Email ou mot de passe incorrect.');
            return res.redirect('/auth/login');
        }

        const isMatch = await bcrypt.compare(password, user.mot_de_passe_hash);

        if (!isMatch) {
            req.flash('error_msg', 'Email ou mot de passe incorrect.');
            return res.redirect('/auth/login');
        }

        // Le rôle est déjà inclus via Prisma (include: { role: true })
        req.session.user = {
            id: user.id_utilisateur,
            name: user.nom_utilisateur,
            email: user.login,
            roleCode: user.role.code,
            roleName: user.role.libelle,
        };

        req.flash('success_msg', 'Connexion réussie !');
        res.redirect('/dashboard');
    } catch (error) {
        console.error('Erreur de connexion:', error);
        req.flash('error_msg', 'Une erreur est survenue, veuillez réessayer.');
        res.redirect('/auth/login');
    }
};

exports.logout = (req, res) => {
    req.session.destroy(() => {
        res.redirect('/auth/login');
    });
};
