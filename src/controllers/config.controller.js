const UserModel = require('../models/User.model');
const RoleModel = require('../models/Role.model');

// ======================
// Utilisateurs
// ======================
exports.getUsers = async (req, res) => {
    try {
        const users = await UserModel.findAll();
        res.render('config/users/index', {
            title: 'Gestion des Utilisateurs',
            users
        });
    } catch (error) {
        console.error('Erreur getUsers:', error);
        req.flash('error_msg', 'Erreur lors de la récupération des utilisateurs.');
        res.redirect('/dashboard');
    }
};

exports.getCreateUser = async (req, res) => {
    try {
        const roles = await RoleModel.findAll();
        res.render('config/users/create', {
            title: 'Ajouter un Utilisateur',
            roles
        });
    } catch (error) {
        console.error('Erreur getCreateUser:', error);
        req.flash('error_msg', 'Erreur lors du chargement du formulaire.');
        res.redirect('/config/users');
    }
};

exports.postCreateUser = async (req, res) => {
    try {
        const { nom_utilisateur, login, password, id_role, actif } = req.body;
        const bcrypt = require('bcryptjs');
        const mot_de_passe_hash = await bcrypt.hash(password, 10);
        
        await UserModel.create({
            nom_utilisateur,
            login,
            mot_de_passe_hash,
            id_role: parseInt(id_role)
        });
        req.flash('success_msg', 'Utilisateur créé avec succès.');
        res.redirect('/config/users');
    } catch (error) {
        console.error('Erreur postCreateUser:', error);
        req.flash('error_msg', 'Erreur lors de la création de l\'utilisateur.');
        res.redirect('/config/users/create');
    }
};

exports.getEditUser = async (req, res) => {
    try {
        const user = await UserModel.findById(parseInt(req.params.id));
        if (!user) {
            req.flash('error_msg', 'Utilisateur introuvable.');
            return res.redirect('/config/users');
        }
        const roles = await RoleModel.findAll();
        res.render('config/users/edit', {
            title: 'Modifier l\'Utilisateur',
            userObj: user,
            roles
        });
    } catch (error) {
        console.error('Erreur getEditUser:', error);
        req.flash('error_msg', 'Erreur lors du chargement de l\'utilisateur.');
        res.redirect('/config/users');
    }
};

exports.postEditUser = async (req, res) => {
    try {
        const { nom_utilisateur, login, id_role, actif, password } = req.body;
        const updateData = {
            nom_utilisateur,
            login,
            id_role: parseInt(id_role),
            actif: actif === 'on' || actif === 'true'
        };

        if (password) {
            const bcrypt = require('bcryptjs');
            updateData.mot_de_passe_hash = await bcrypt.hash(password, 10);
        }

        await UserModel.update(parseInt(req.params.id), updateData);
        req.flash('success_msg', 'Utilisateur mis à jour avec succès.');
        res.redirect('/config/users');
    } catch (error) {
        console.error('Erreur postEditUser:', error);
        req.flash('error_msg', 'Erreur lors de la mise à jour de l\'utilisateur.');
        res.redirect('/config/users');
    }
};

exports.deleteUser = async (req, res) => {
    try {
        if (req.session.user.id === parseInt(req.params.id)) {
            req.flash('error_msg', 'Vous ne pouvez pas supprimer votre propre compte.');
            return res.redirect('/config/users');
        }
        await UserModel.delete(parseInt(req.params.id));
        req.flash('success_msg', 'Utilisateur supprimé avec succès.');
        res.redirect('/config/users');
    } catch (error) {
        console.error('Erreur deleteUser:', error);
        req.flash('error_msg', 'Erreur lors de la suppression de l\'utilisateur.');
        res.redirect('/config/users');
    }
};

// ======================
// Rôles
// ======================
exports.getRoles = async (req, res) => {
    try {
        const roles = await RoleModel.findAll();
        res.render('config/roles/index', {
            title: 'Gestion des Rôles',
            roles
        });
    } catch (error) {
        console.error('Erreur getRoles:', error);
        req.flash('error_msg', 'Erreur lors de la récupération des rôles.');
        res.redirect('/dashboard');
    }
};

exports.getCreateRole = (req, res) => {
    res.render('config/roles/create', {
        title: 'Ajouter un Rôle'
    });
};

exports.postCreateRole = async (req, res) => {
    try {
        const { code, libelle, description } = req.body;
        await RoleModel.create({ code, libelle, description });
        req.flash('success_msg', 'Rôle créé avec succès.');
        res.redirect('/config/roles');
    } catch (error) {
        console.error('Erreur postCreateRole:', error);
        req.flash('error_msg', 'Erreur lors de la création du rôle.');
        res.redirect('/config/roles/create');
    }
};

exports.getEditRole = async (req, res) => {
    try {
        const role = await RoleModel.findById(parseInt(req.params.id));
        if (!role) {
            req.flash('error_msg', 'Rôle introuvable.');
            return res.redirect('/config/roles');
        }
        res.render('config/roles/edit', {
            title: 'Modifier le Rôle',
            role
        });
    } catch (error) {
        console.error('Erreur getEditRole:', error);
        req.flash('error_msg', 'Erreur lors du chargement du rôle.');
        res.redirect('/config/roles');
    }
};

exports.postEditRole = async (req, res) => {
    try {
        const { code, libelle, description } = req.body;
        await RoleModel.update(parseInt(req.params.id), { code, libelle, description });
        req.flash('success_msg', 'Rôle mis à jour avec succès.');
        res.redirect('/config/roles');
    } catch (error) {
        console.error('Erreur postEditRole:', error);
        req.flash('error_msg', 'Erreur lors de la mise à jour du rôle.');
        res.redirect('/config/roles');
    }
};

exports.deleteRole = async (req, res) => {
    try {
        await RoleModel.delete(parseInt(req.params.id));
        req.flash('success_msg', 'Rôle supprimé avec succès.');
        res.redirect('/config/roles');
    } catch (error) {
        console.error('Erreur deleteRole:', error);
        req.flash('error_msg', 'Erreur lors de la suppression du rôle. Il est peut-être lié à des utilisateurs.');
        res.redirect('/config/roles');
    }
};
