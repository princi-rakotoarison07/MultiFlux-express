const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const tarifService = require('../services/tarif.service');

exports.getArticles = async (req, res) => {
    try {
        const articles = await prisma.article.findMany({
            include: {
                categorie: true,
                parent: true
            },
            orderBy: { id_article: 'desc' }
        });

        res.render('catalogue/articles/index', {
            title: 'Catalogue des Articles',
            articles
        });
    } catch (error) {
        console.error('Erreur getArticles:', error);
        req.flash('error_msg', 'Erreur lors du chargement des articles.');
        res.redirect('/dashboard');
    }
};

exports.getCreateArticle = async (req, res) => {
    try {
        const categories = await prisma.categorieArticle.findMany({
            where: { actif: true }
        });
        const parents = await prisma.article.findMany({
            where: { type_article: 'service', id_article_parent: null, actif: true }
        });

        res.render('catalogue/articles/form', {
            title: 'Ajouter un article',
            article: null,
            categories,
            parents
        });
    } catch (error) {
        console.error('Erreur getCreateArticle:', error);
        req.flash('error_msg', 'Erreur lors du chargement du formulaire.');
        res.redirect('/catalogue/articles');
    }
};

exports.postCreateArticle = async (req, res) => {
    try {
        const { code, nom, id_categorie, type_article, id_article_parent, unite_mesure, description } = req.body;
        const actif = req.body.actif === 'on';
        const gere_stock = req.body.gere_stock === 'on';

        const data = {
            code,
            nom,
            id_categorie: parseInt(id_categorie),
            type_article,
            actif,
            description,
            unite_mesure: type_article === 'consommable' ? (unite_mesure || 'unite') : 'unite',
            gere_stock: type_article === 'consommable' ? gere_stock : false,
            id_article_parent: id_article_parent ? parseInt(id_article_parent) : null
        };

        await prisma.article.create({ data });
        req.flash('success_msg', 'Article créé avec succès.');
        res.redirect('/catalogue/articles');
    } catch (error) {
        console.error('Erreur postCreateArticle:', error);
        if (error.code === 'P2002') {
            req.flash('error_msg', 'Ce code article existe déjà.');
        } else {
            req.flash('error_msg', 'Erreur lors de la création de l\'article.');
        }
        res.redirect('/catalogue/articles/create');
    }
};

exports.getEditArticle = async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const article = await prisma.article.findUnique({
            where: { id_article: id }
        });

        if (!article) {
            req.flash('error_msg', 'Article introuvable.');
            return res.redirect('/catalogue/articles');
        }

        const categories = await prisma.categorieArticle.findMany({
            where: { actif: true }
        });
        const parents = await prisma.article.findMany({
            where: { type_article: 'service', id_article_parent: null, actif: true, id_article: { not: id } }
        });

        res.render('catalogue/articles/form', {
            title: 'Modifier l\'article',
            article,
            categories,
            parents
        });
    } catch (error) {
        console.error('Erreur getEditArticle:', error);
        req.flash('error_msg', 'Erreur lors du chargement de l\'article.');
        res.redirect('/catalogue/articles');
    }
};

exports.postEditArticle = async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const { code, nom, id_categorie, type_article, id_article_parent, unite_mesure, description } = req.body;
        const actif = req.body.actif === 'on';
        const gere_stock = req.body.gere_stock === 'on';

        const data = {
            code,
            nom,
            id_categorie: parseInt(id_categorie),
            type_article,
            actif,
            description,
            unite_mesure: type_article === 'consommable' ? (unite_mesure || 'unite') : 'unite',
            gere_stock: type_article === 'consommable' ? gere_stock : false,
            id_article_parent: id_article_parent ? parseInt(id_article_parent) : null
        };

        if (!actif) {
            const current = await prisma.article.findUnique({ where: { id_article: id } });
            if (current.actif) {
                const countComposants = await prisma.articleComposant.count({
                    where: { id_article_consommable: id }
                });
                if (countComposants > 0) {
                    req.flash('error_msg', 'Impossible de désactiver un article utilisé dans une nomenclature.');
                    return res.redirect(`/catalogue/articles/edit/${id}`);
                }
            }
        }
        
        await prisma.article.update({
            where: { id_article: id },
            data
        });
        req.flash('success_msg', 'Article mis à jour avec succès.');
        res.redirect('/catalogue/articles');
    } catch (error) {
        console.error('Erreur postEditArticle:', error);
        if (error.code === 'P2002') {
            req.flash('error_msg', 'Ce code article existe déjà.');
        } else {
            req.flash('error_msg', 'Erreur lors de la mise à jour de l\'article.');
        }
        res.redirect(`/catalogue/articles/edit/${req.params.id}`);
    }
};

exports.deleteArticle = async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        
        await prisma.article.delete({
            where: { id_article: id }
        });
        req.flash('success_msg', 'Article supprimé avec succès.');
    } catch (error) {
        console.error('Erreur deleteArticle:', error);
        req.flash('error_msg', 'Impossible de supprimer cet article car il est utilisé dans l\'application (stock, nomenclature, documents...).');
    }
    res.redirect('/catalogue/articles');
};

// ==========================================
// PHASE 3.2 & 3.3 : DETAILS, TARIFS, NOMENCLATURE
// ==========================================

exports.getArticleDetails = async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const article = await prisma.article.findUnique({
            where: { id_article: id },
            include: { categorie: true, parent: true }
        });

        if (!article) {
            req.flash('error_msg', 'Article introuvable.');
            return res.redirect('/catalogue/articles');
        }

        // Get Tarifs history
        const tarifs = await prisma.tarif.findMany({
            where: { id_article: id },
            orderBy: { date_debut: 'desc' }
        });

        const tarifActif = await tarifService.getTarifActif(id);

        let consommablesDisponibles = [];
        let stockInfo = null;
        let mouvements30j = [];

        if (article.type_article === 'service') {
            consommablesDisponibles = await prisma.article.findMany({
                where: { type_article: 'consommable', actif: true },
                orderBy: { nom: 'asc' }
            });
        }

        if (article.gere_stock) {
            stockInfo = await prisma.stock.findUnique({
                where: { id_article: id }
            });
            const thirtyDaysAgo = new Date();
            thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
            
            mouvements30j = await prisma.mouvementStock.findMany({
                where: {
                    id_article: id,
                    date_mouvement: { gte: thirtyDaysAgo }
                },
                orderBy: { date_mouvement: 'asc' }
            });
        }

        // Serialize BigInt for the view
        const serializeBigInt = (data) => JSON.parse(JSON.stringify(data, (key, value) =>
            typeof value === 'bigint' ? value.toString() : value
        ));

        res.render('catalogue/articles/detail', {
            title: `Détails : ${article.nom}`,
            article,
            tarifs,
            tarifActif,
            consommablesDisponibles,
            stockInfo,
            mouvements30j: serializeBigInt(mouvements30j)
        });
    } catch (error) {
        console.error('Erreur getArticleDetails:', error);
        req.flash('error_msg', 'Erreur lors du chargement des détails de l\'article.');
        res.redirect('/catalogue/articles');
    }
};

// TARIFS (POST)
exports.postTarif = async (req, res) => {
    const id = parseInt(req.params.id);
    try {
        const { prix_unitaire, date_debut } = req.body;
        const id_utilisateur = req.session.user ? req.session.user.id_utilisateur : null;

        await tarifService.creerNouveauTarif(id, parseFloat(prix_unitaire), date_debut, id_utilisateur);
        req.flash('success_msg', 'Nouveau tarif appliqué avec succès.');
    } catch (error) {
        console.error('Erreur postTarif:', error);
        req.flash('error_msg', error.message || 'Erreur lors de la création du tarif.');
    }
    res.redirect(`/catalogue/articles/${id}`);
};

// API: Get Tarif Actif
exports.apiGetTarifActif = async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const tarif = await tarifService.getTarifActif(id);
        if (!tarif) return res.status(404).json({ error: "Aucun tarif actif" });
        res.json(tarif);
    } catch (error) {
        res.status(500).json({ error: "Erreur serveur" });
    }
};

// API: Composants (Nomenclature)
exports.apiGetComposants = async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const composants = await prisma.articleComposant.findMany({
            where: { id_article_service: id },
            include: { consommable: true }
        });
        res.json(composants);
    } catch (error) {
        res.status(500).json({ error: "Erreur serveur" });
    }
};

exports.apiPostComposant = async (req, res) => {
    try {
        const id_service = parseInt(req.params.id);
        const { id_article_consommable, quantite_consommee } = req.body;
        
        if (id_service === parseInt(id_article_consommable)) {
            return res.status(400).json({ error: "Un article ne peut pas se composer de lui-même." });
        }

        const composant = await prisma.articleComposant.create({
            data: {
                id_article_service: id_service,
                id_article_consommable: parseInt(id_article_consommable),
                quantite_consommee: parseFloat(quantite_consommee)
            },
            include: { consommable: true }
        });
        res.json(composant);
    } catch (error) {
        if (error.code === 'P2002') {
            res.status(400).json({ error: "Ce composant existe déjà dans la nomenclature." });
        } else {
            res.status(500).json({ error: "Erreur lors de l'ajout du composant." });
        }
    }
};

exports.apiDeleteComposant = async (req, res) => {
    try {
        const id_composant = parseInt(req.params.id_composant);
        await prisma.articleComposant.delete({
            where: { id_composant: id_composant }
        });
        res.json({ success: true });
    } catch (error) {
        res.status(500).json({ error: "Erreur lors de la suppression." });
    }
};
