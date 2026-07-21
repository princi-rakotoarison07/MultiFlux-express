const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

exports.creerNouveauTarif = async (id_article, prix_unitaire, date_debut, id_utilisateur) => {
    return await prisma.$transaction(async (tx) => {
        // 1. Récupérer le tarif actif courant (date_fin IS NULL)
        const tarifActif = await tx.tarif.findFirst({
            where: {
                id_article: id_article,
                date_fin: null
            }
        });

        const newDateDebut = new Date(date_debut);

        if (tarifActif) {
            // Validate that the new date_debut is strictly after the old date_debut
            const oldDateDebut = new Date(tarifActif.date_debut);
            if (newDateDebut <= oldDateDebut) {
                throw new Error("La date de début du nouveau tarif doit être postérieure à la date de début du tarif actuel.");
            }

            // 2. Le clôturer : date_fin = date_debut_nouveau - 1 JOUR
            const dateFinPrecedente = new Date(newDateDebut);
            dateFinPrecedente.setDate(dateFinPrecedente.getDate() - 1);

            await tx.tarif.update({
                where: { id_tarif: tarifActif.id_tarif },
                data: { date_fin: dateFinPrecedente }
            });
        }

        // 3. Insérer le nouveau tarif avec date_fin = NULL
        const nouveauTarif = await tx.tarif.create({
            data: {
                id_article: id_article,
                prix_unitaire: prix_unitaire,
                date_debut: newDateDebut,
                date_fin: null,
                id_utilisateur: id_utilisateur
            }
        });

        return nouveauTarif;
    });
};

exports.getTarifActif = async (id_article) => {
    // Retourne le tarif dont date_fin IS NULL (ou date_debut <= NOW() <= date_fin)
    const now = new Date();
    const tarif = await prisma.tarif.findFirst({
        where: {
            id_article: id_article,
            OR: [
                { date_fin: null },
                {
                    date_debut: { lte: now },
                    date_fin: { gte: now }
                }
            ]
        },
        orderBy: {
            date_debut: 'desc'
        }
    });
    return tarif;
};
