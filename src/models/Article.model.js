const prisma = require('../config/prisma');

class ArticleModel {
    /**
     * Récupère tous les articles actifs, avec filtre optionnel par type
     */
    static async findAll(type = null) {
        const where = { actif: true };
        if (type) {
            where.type_article = type;
        }

        return prisma.article.findMany({
            where,
            include: {
                categorie: true,
            },
            orderBy: { nom: 'asc' },
        });
    }

    /**
     * Récupère un article par son ID avec sa catégorie
     */
    static async findById(id) {
        return prisma.article.findUnique({
            where: { id_article: id },
            include: {
                categorie: true,
                parent: true,
                enfants: true,
            },
        });
    }

    /**
     * Récupère le tarif actif d'un article
     */
    static async getActiveTarif(articleId) {
        const tarif = await prisma.tarif.findFirst({
            where: {
                id_article: articleId,
                OR: [
                    { date_fin: null },
                    { date_fin: { gte: new Date() } },
                ],
            },
            orderBy: { date_debut: 'desc' },
        });
        return tarif ? tarif.prix_unitaire : 0;
    }

    /**
     * Récupère les composants (nomenclature) d'un service
     */
    static async getComponents(serviceId) {
        return prisma.articleComposant.findMany({
            where: { id_article_service: serviceId },
            include: {
                consommable: true,
            },
        });
    }

    /**
     * Récupère tous les articles avec stock géré
     */
    static async findStockItems() {
        return prisma.article.findMany({
            where: {
                actif: true,
                gere_stock: true,
            },
            include: {
                categorie: true,
                stock: true,
            },
            orderBy: { nom: 'asc' },
        });
    }
}

module.exports = ArticleModel;
