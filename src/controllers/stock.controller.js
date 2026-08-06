const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const stockService = require('../services/stock.service');

// ==========================================
// NIVEAUX DE STOCK
// ==========================================
exports.getNiveauxStock = async (req, res) => {
    try {
        // Find all articles that have gere_stock = true
        // And include their current stock
        const articlesStock = await prisma.article.findMany({
            where: { gere_stock: true, actif: true },
            include: {
                stock: true,
                categorie: true
            },
            orderBy: { nom: 'asc' }
        });

        res.render('stock/niveaux/index', {
            title: 'Niveaux de Stock',
            articlesStock
        });
    } catch (error) {
        console.error('Erreur getNiveauxStock:', error);
        req.flash('error_msg', 'Erreur lors du chargement des niveaux de stock.');
        res.redirect('/dashboard');
    }
};

exports.postUpdateSeuil = async (req, res) => {
    try {
        const id_article = parseInt(req.body.id_article);
        const seuil_alerte = parseFloat(req.body.seuil_alerte);

        await prisma.stock.upsert({
            where: { id_article },
            update: { seuil_alerte },
            create: {
                id_article,
                quantite_actuelle: 0,
                seuil_alerte
            }
        });
        
        req.flash('success_msg', 'Seuil d\'alerte mis à jour.');
        res.redirect('/stock/niveaux');
    } catch (error) {
        console.error('Erreur postUpdateSeuil:', error);
        req.flash('error_msg', 'Erreur lors de la mise à jour du seuil.');
        res.redirect('/stock/niveaux');
    }
};

// ==========================================
// MOUVEMENTS DE STOCK
// ==========================================
exports.getMouvements = async (req, res) => {
    try {
        // Mouvements list is loaded via AJAX for performance
        // We only render the view here, passing articles for the filter
        const articles = await prisma.article.findMany({
            where: { gere_stock: true },
            orderBy: { nom: 'asc' }
        });

        res.render('stock/mouvements/index', {
            title: 'Journal des Mouvements',
            articles
        });
    } catch (error) {
        console.error('Erreur getMouvements:', error);
        req.flash('error_msg', 'Erreur lors du chargement des mouvements.');
        res.redirect('/stock/niveaux');
    }
};

exports.apiGetMouvements = async (req, res) => {
    try {
        const page = parseInt(req.query.page) || 1;
        const limit = 50; // max 50 items per page
        const skip = (page - 1) * limit;
        
        const id_article = req.query.id_article ? parseInt(req.query.id_article) : undefined;
        const type_mouvement = req.query.type_mouvement || undefined;
        
        const where = {};
        if (id_article) where.id_article = id_article;
        if (type_mouvement) where.type_mouvement = type_mouvement;

        // Ensure Prisma safely serializes BigInt (which id_mouvement and id_document_ligne use)
        // Express res.json() will crash if BigInt is passed directly, so we need to stringify it.
        const serializeBigInt = (data) => JSON.parse(JSON.stringify(data, (key, value) =>
            typeof value === 'bigint' ? value.toString() : value
        ));

        const mouvements = await prisma.mouvementStock.findMany({
            where,
            include: {
                article: { select: { code: true, nom: true, unite_mesure: true } },
                utilisateur: { select: { login: true, nom_utilisateur: true } }
            },
            orderBy: { date_mouvement: 'desc' },
            skip,
            take: limit
        });

        const total = await prisma.mouvementStock.count({ where });

        res.json(serializeBigInt({
            mouvements,
            pagination: {
                total,
                page,
                pages: Math.ceil(total / limit)
            }
        }));
    } catch (error) {
        console.error('Erreur apiGetMouvements:', error);
        res.status(500).json({ error: 'Erreur serveur' });
    }
};

// ==========================================
// AJUSTEMENT DE STOCK (ADMIN)
// ==========================================
exports.postAjustementStock = async (req, res) => {
    try {
        const { id_article, type_mouvement, motif, quantite, commentaire } = req.body;
        const id_utilisateur = req.session.user.id_utilisateur;

        if (!['ajustement_inventaire', 'perte_casse'].includes(motif)) {
            req.flash('error_msg', 'Motif non autorisé pour un ajustement manuel.');
            return res.redirect('/stock/niveaux');
        }

        await prisma.$transaction(async (tx) => {
            await stockService.enregistrerMouvement(tx, {
                id_article: parseInt(id_article),
                type_mouvement,
                motif,
                quantite: parseFloat(quantite),
                id_utilisateur,
                commentaire
            });
        });

        req.flash('success_msg', 'Ajustement de stock enregistré.');
        res.redirect('/stock/niveaux');
    } catch (error) {
        console.error('Erreur postAjustementStock:', error);
        req.flash('error_msg', error.message || 'Erreur lors de l\'ajustement.');
        res.redirect('/stock/niveaux');
    }
};
