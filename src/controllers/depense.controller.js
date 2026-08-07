const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const stockService = require('../services/stock.service');

exports.getDepenses = async (req, res) => {
    try {
        const { date_debut, date_fin } = req.query;
        const now = new Date();

        // Par défaut : mois courant (1er jour → dernier jour)
        const filterDebut = date_debut
            ? new Date(date_debut)
            : new Date(now.getFullYear(), now.getMonth(), 1);
        const filterFin = date_fin
            ? new Date(date_fin + 'T23:59:59')
            : new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59);

        const depenses = await prisma.depense.findMany({
            where: {
                date_depense: {
                    gte: filterDebut,
                    lte: filterFin
                }
            },
            include: {
                categorie: true,
                article: true,
                utilisateur: true
            },
            orderBy: { date_depense: 'desc' }
        });

        const totalDepenses = depenses.reduce((acc, dep) => acc + parseFloat(dep.montant), 0);

        const categories = await prisma.categorieDepense.findMany({
            where: { actif: true },
            orderBy: { libelle: 'asc' }
        });

        const articles = await prisma.article.findMany({
            where: { actif: true, type_article: 'consommable', gere_stock: true },
            orderBy: { nom: 'asc' }
        });

        // Format dates for the input[type=date] value attributes (YYYY-MM-DD)
        const fmtDate = (d) => d.toISOString().split('T')[0];

        res.render('depenses/index', {
            title: 'Gestion des Dépenses',
            depenses,
            totalDepenses,
            categories,
            articles,
            filterDebut: fmtDate(filterDebut),
            filterFin: fmtDate(filterFin)
        });

    } catch (error) {
        console.error('Erreur getDepenses:', error);
        req.flash('error_msg', 'Erreur lors du chargement des dépenses.');
        res.redirect('/dashboard');
    }
};

exports.postCreateDepense = async (req, res) => {
    try {
        const { id_categorie_depense, id_article, date_depense, description } = req.body;
        const quantite = req.body.quantite ? parseFloat(req.body.quantite) : null;
        const prix_unitaire = req.body.prix_unitaire ? parseFloat(req.body.prix_unitaire) : null;
        const montant = parseFloat(req.body.montant);
        const id_utilisateur = req.session.user.id_utilisateur;

        // Check category logic
        const categorie = await prisma.categorieDepense.findUnique({
            where: { id_categorie_depense: parseInt(id_categorie_depense) }
        });

        if (categorie.necessite_article) {
            if (!id_article || !quantite || !prix_unitaire) {
                req.flash('error_msg', 'Cette catégorie de dépense nécessite de renseigner l\'article, la quantité et le prix unitaire.');
                return res.redirect('/depenses');
            }
        }

        await prisma.$transaction(async (tx) => {
            // 1. Create Depense
            const depense = await tx.depense.create({
                data: {
                    id_categorie_depense: parseInt(id_categorie_depense),
                    id_article: id_article ? parseInt(id_article) : null,
                    quantite: categorie.necessite_article ? quantite : null,
                    prix_unitaire: categorie.necessite_article ? prix_unitaire : null,
                    montant,
                    date_depense: new Date(date_depense),
                    id_utilisateur,
                    description
                }
            });

            // 2. If article + necessite_article -> Mouvement de stock (ENTREE)
            if (categorie.necessite_article && id_article && quantite > 0) {
                await stockService.enregistrerMouvement(tx, {
                    id_article: parseInt(id_article),
                    type_mouvement: 'entree',
                    motif: 'achat_approvisionnement',
                    quantite: quantite,
                    id_depense: depense.id_depense,
                    id_utilisateur: id_utilisateur,
                    commentaire: `Achat / Dépense n°${depense.id_depense}`
                });
            }
        });

        req.flash('success_msg', 'Dépense enregistrée avec succès.');
        res.redirect('/depenses');
    } catch (error) {
        console.error('Erreur postCreateDepense:', error);
        req.flash('error_msg', 'Erreur lors de l\'enregistrement de la dépense.');
        res.redirect('/depenses');
    }
};

exports.deleteDepense = async (req, res) => {
    try {
        const id = parseInt(req.params.id);

        await prisma.$transaction(async (tx) => {
            // Revert stock movement if necessary
            const depense = await tx.depense.findUnique({ where: { id_depense: id } });
            
            if (depense.id_article && depense.quantite > 0) {
                await stockService.enregistrerMouvement(tx, {
                    id_article: depense.id_article,
                    type_mouvement: 'sortie',
                    motif: 'ajustement_inventaire',
                    quantite: parseFloat(depense.quantite),
                    id_utilisateur: req.session.user.id_utilisateur,
                    commentaire: `Annulation de la dépense n°${id}`
                });
                
                // Delete associated stock movements created originally by this expense
                await tx.mouvementStock.deleteMany({
                    where: { id_depense: id }
                });
            }

            // Finally, delete the expense
            await tx.depense.delete({ where: { id_depense: id } });
        });

        req.flash('success_msg', 'Dépense supprimée.');
    } catch (error) {
        console.error('Erreur deleteDepense:', error);
        req.flash('error_msg', 'Erreur lors de la suppression de la dépense.');
    }
    res.redirect('/depenses');
};
