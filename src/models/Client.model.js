const prisma = require('../config/prisma');

class ClientModel {
    /**
     * Liste tous les clients actifs
     */
    static async findAll() {
        return prisma.client.findMany({
            where: { actif: true },
            orderBy: { nom: 'asc' },
        });
    }

    /**
     * Recherche un client par ID
     */
    static async findById(id) {
        return prisma.client.findUnique({
            where: { id_client: id },
            include: {
                documents: {
                    orderBy: { created_at: 'desc' },
                    take: 10,
                },
            },
        });
    }

    /**
     * Crée un nouveau client
     */
    static async create(data) {
        return prisma.client.create({
            data: {
                code: data.code || null,
                nom: data.nom,
                telephone: data.telephone || null,
                email: data.email || null,
                adresse: data.adresse || null,
            },
        });
    }

    /**
     * Met à jour un client
     */
    static async update(id, data) {
        return prisma.client.update({
            where: { id_client: id },
            data,
        });
    }
}

module.exports = ClientModel;
