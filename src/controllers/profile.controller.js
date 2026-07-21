const bcrypt = require('bcryptjs');
const prisma = require('../config/prisma');

exports.getProfile = (req, res) => {
    res.render('profile/index', {
        title: 'Mon Profil',
        user: req.session.user
    });
};

exports.postChangePassword = async (req, res) => {
    const { currentPassword, newPassword, confirmPassword } = req.body;
    
    if (newPassword !== confirmPassword) {
        req.flash('error_msg', 'Les nouveaux mots de passe ne correspondent pas.');
        return res.redirect('/profile');
    }

    try {
        const userId = req.session.user.id;
        const user = await prisma.utilisateur.findUnique({ where: { id_utilisateur: userId } });

        const isMatch = await bcrypt.compare(currentPassword, user.mot_de_passe_hash);
        if (!isMatch) {
            req.flash('error_msg', 'Mot de passe actuel incorrect.');
            return res.redirect('/profile');
        }

        const hashed = await bcrypt.hash(newPassword, 10);
        await prisma.utilisateur.update({
            where: { id_utilisateur: userId },
            data: { mot_de_passe_hash: hashed }
        });

        req.flash('success_msg', 'Mot de passe modifié avec succès.');
        res.redirect('/profile');
    } catch (error) {
        console.error('Erreur postChangePassword:', error);
        req.flash('error_msg', 'Erreur lors du changement de mot de passe.');
        res.redirect('/profile');
    }
};
