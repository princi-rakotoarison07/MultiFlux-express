const prisma = require('../config/prisma');

class PaymentModel {
    /**
     * Liste tous les modes de paiement actifs
     */
    static async getModes() {
        return prisma.modePaiement.findMany({
            where: { actif: true },
            orderBy: { libelle: 'asc' },
        });
    }

    /**
     * Récupère les paiements d'un document
     */
    static async findByDocument(documentId) {
        return prisma.paiement.findMany({
            where: { id_document: documentId },
            include: {
                mode_paiement: true,
                utilisateur: true,
            },
            orderBy: { date_paiement: 'asc' },
        });
    }

    /**
     * Crée un paiement
     */
    static async create(data) {
        return prisma.paiement.create({
            data: {
                id_document: data.id_document,
                montant: data.montant,
                id_mode_paiement: data.id_mode_paiement,
                date_paiement: data.date_paiement,
                id_utilisateur: data.id_utilisateur || null,
                commentaire: data.commentaire || null,
            },
        });
    }

    /**
     * Total payé pour un document
     */
    static async getTotalPaid(documentId) {
        const result = await prisma.paiement.aggregate({
            _sum: { montant: true },
            where: { id_document: documentId },
        });
        return result._sum.montant || 0;
    }
}

module.exports = PaymentModel;
