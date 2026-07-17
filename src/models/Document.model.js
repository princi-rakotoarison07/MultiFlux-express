const prisma = require('../config/prisma');

class DocumentModel {
    /**
     * Chiffre d'affaires du jour (factures validées/payées)
     */
    static async getDailyRevenue() {
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const tomorrow = new Date(today);
        tomorrow.setDate(tomorrow.getDate() + 1);

        const result = await prisma.document.aggregate({
            _sum: { montant_net: true },
            where: {
                type_document: 'facture',
                statut: { in: ['valide', 'payee', 'partiellement_payee'] },
                date_document: {
                    gte: today,
                    lt: tomorrow,
                },
            },
        });
        return result._sum.montant_net || 0;
    }

    /**
     * Nombre de factures validées ce mois-ci
     */
    static async getMonthlyValidatedInvoicesCount() {
        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const startOfNextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);

        return prisma.document.count({
            where: {
                type_document: 'facture',
                statut: { in: ['valide', 'payee', 'partiellement_payee'] },
                date_document: {
                    gte: startOfMonth,
                    lt: startOfNextMonth,
                },
            },
        });
    }

    /**
     * Nombre de proformas en attente
     */
    static async getPendingProformasCount() {
        return prisma.document.count({
            where: {
                type_document: 'proforma',
                statut: 'valide',
            },
        });
    }

    /**
     * Récupère un document par ID avec ses lignes et paiements
     */
    static async findById(id) {
        return prisma.document.findUnique({
            where: { id_document: id },
            include: {
                client: true,
                utilisateur: true,
                lignes: {
                    include: {
                        article: true,
                        tarif: true,
                    },
                    orderBy: { ordre_affichage: 'asc' },
                },
                paiements: {
                    include: {
                        mode_paiement: true,
                    },
                },
            },
        });
    }

    /**
     * Liste les documents avec filtre par type et pagination
     */
    static async findAll({ type = null, page = 1, limit = 20 } = {}) {
        const where = {};
        if (type) where.type_document = type;

        const [documents, total] = await Promise.all([
            prisma.document.findMany({
                where,
                include: {
                    client: true,
                    utilisateur: true,
                },
                orderBy: { created_at: 'desc' },
                skip: (page - 1) * limit,
                take: limit,
            }),
            prisma.document.count({ where }),
        ]);

        return { documents, total, page, totalPages: Math.ceil(total / limit) };
    }
}

module.exports = DocumentModel;
