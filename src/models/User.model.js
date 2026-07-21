const prisma = require('../config/prisma');

class UserModel {
    /**
     * Recherche un utilisateur actif par son email (login)
     */
    static async findByEmail(email) {
        return prisma.utilisateur.findFirst({
            where: {
                login: email,
                actif: true,
            },
            include: {
                role: true,
            },
        });
    }

    /**
     * Recherche un utilisateur par son ID
     */
    static async findById(id) {
        return prisma.utilisateur.findUnique({
            where: { id_utilisateur: id },
            include: {
                role: true,
            },
        });
    }

    /**
     * Crée un nouvel utilisateur
     */
    static async create(data) {
        return prisma.utilisateur.create({
            data: {
                nom_utilisateur: data.nom_utilisateur,
                login: data.login,
                mot_de_passe_hash: data.mot_de_passe_hash,
                id_role: data.id_role,
                actif: true,
            },
        });
    }

    /**
     * Liste tous les utilisateurs avec leur rôle
     */
    static async findAll() {
        return prisma.utilisateur.findMany({
            include: {
                role: true,
            },
            orderBy: { nom_utilisateur: 'asc' },
        });
    }

    /**
     * Met à jour un utilisateur
     */
    static async update(id, data) {
        return prisma.utilisateur.update({
            where: { id_utilisateur: id },
            data,
        });
    }

    /**
     * Supprime un utilisateur
     */
    static async delete(id) {
        return prisma.utilisateur.delete({
            where: { id_utilisateur: id },
        });
    }
}

module.exports = UserModel;
