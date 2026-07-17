const prisma = require('../config/prisma');

class StockModel {
    /**
     * Récupère tous les articles en stock avec alerte
     */
    static async findAll() {
        return prisma.stock.findMany({
            include: {
                article: {
                    include: {
                        categorie: true,
                    },
                },
            },
            orderBy: { article: { nom: 'asc' } },
        });
    }

    /**
     * Récupère les articles en alerte de stock (quantité <= seuil)
     */
    static async getAlerts() {
        const stocks = await prisma.stock.findMany({
            include: {
                article: {
                    include: { categorie: true },
                },
            },
        });
        // Filtrer côté JS car Prisma ne supporte pas la comparaison entre deux colonnes
        return stocks.filter(s =>
            Number(s.quantite_actuelle) <= Number(s.seuil_alerte)
        );
    }

    /**
     * Met à jour la quantité d'un article en stock
     */
    static async updateQuantity(articleId, newQuantity) {
        return prisma.stock.update({
            where: { id_article: articleId },
            data: { quantite_actuelle: newQuantity },
        });
    }
}

module.exports = StockModel;
