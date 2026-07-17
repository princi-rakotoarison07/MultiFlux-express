const prisma = require('../config/prisma');

class ExpenseModel {
    /**
     * Total des dépenses du mois en cours
     */
    static async getMonthlyTotal() {
        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
        const startOfNextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);

        const result = await prisma.depense.aggregate({
            _sum: { montant: true },
            where: {
                date_depense: {
                    gte: startOfMonth,
                    lt: startOfNextMonth,
                },
            },
        });
        return result._sum.montant || 0;
    }

    /**
     * Liste les dépenses avec filtre et pagination
     */
    static async findAll({ page = 1, limit = 20, categorieId = null } = {}) {
        const where = {};
        if (categorieId) where.id_categorie_depense = categorieId;

        const [depenses, total] = await Promise.all([
            prisma.depense.findMany({
                where,
                include: {
                    categorie: true,
                    article: true,
                    utilisateur: true,
                },
                orderBy: { date_depense: 'desc' },
                skip: (page - 1) * limit,
                take: limit,
            }),
            prisma.depense.count({ where }),
        ]);

        return { depenses, total, page, totalPages: Math.ceil(total / limit) };
    }

    /**
     * Crée une dépense
     */
    static async create(data) {
        return prisma.depense.create({ data });
    }
}

module.exports = ExpenseModel;
