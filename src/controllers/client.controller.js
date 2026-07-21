const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

// ==========================================
// LIST
// ==========================================
exports.getClients = async (req, res) => {
    try {
        const clients = await prisma.client.findMany({
            orderBy: { id_client: 'desc' }
        });

        res.render('clients/index', {
            title: 'Gestion des Clients',
            clients
        });
    } catch (error) {
        console.error('Erreur getClients:', error);
        req.flash('error_msg', 'Erreur lors du chargement des clients.');
        res.redirect('/dashboard');
    }
};

// ==========================================
// CREATE
// ==========================================
exports.getCreateClient = async (req, res) => {
    res.render('clients/form', {
        title: 'Nouveau Client',
        client: null
    });
};

exports.postCreateClient = async (req, res) => {
    try {
        const { code, nom, telephone, email, adresse } = req.body;
        const actif = req.body.actif === 'on';

        await prisma.client.create({
            data: {
                code: code || null,
                nom,
                telephone: telephone || null,
                email: email || null,
                adresse: adresse || null,
                actif
            }
        });
        req.flash('success_msg', 'Client créé avec succès.');
        res.redirect('/clients');
    } catch (error) {
        console.error('Erreur postCreateClient:', error);
        if (error.code === 'P2002') {
            req.flash('error_msg', 'Ce code client existe déjà.');
        } else {
            req.flash('error_msg', 'Erreur lors de la création du client.');
        }
        res.redirect('/clients/create');
    }
};

// ==========================================
// EDIT
// ==========================================
exports.getEditClient = async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const client = await prisma.client.findUnique({
            where: { id_client: id }
        });

        if (!client) {
            req.flash('error_msg', 'Client introuvable.');
            return res.redirect('/clients');
        }

        res.render('clients/form', {
            title: 'Modifier le client',
            client
        });
    } catch (error) {
        console.error('Erreur getEditClient:', error);
        req.flash('error_msg', 'Erreur lors du chargement du client.');
        res.redirect('/clients');
    }
};

exports.postEditClient = async (req, res) => {
    const id = parseInt(req.params.id);
    try {
        const { code, nom, telephone, email, adresse } = req.body;
        const actif = req.body.actif === 'on';

        await prisma.client.update({
            where: { id_client: id },
            data: {
                code: code || null,
                nom,
                telephone: telephone || null,
                email: email || null,
                adresse: adresse || null,
                actif
            }
        });
        req.flash('success_msg', 'Client mis à jour avec succès.');
        res.redirect('/clients');
    } catch (error) {
        console.error('Erreur postEditClient:', error);
        if (error.code === 'P2002') {
            req.flash('error_msg', 'Ce code client existe déjà.');
        } else {
            req.flash('error_msg', 'Erreur lors de la mise à jour du client.');
        }
        res.redirect(`/clients/edit/${id}`);
    }
};

// ==========================================
// DELETE (avec protection Client Passager)
// ==========================================
exports.deleteClient = async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const client = await prisma.client.findUnique({
            where: { id_client: id }
        });

        // Protéger le client "Client Passager" (code = PASSAGER)
        if (client && client.code === 'PASSAGER') {
            req.flash('error_msg', 'Le "Client Passager" est un client système et ne peut pas être supprimé.');
            return res.redirect('/clients');
        }

        // Vérifier si le client a des documents liés
        const countDocs = await prisma.document.count({
            where: { id_client: id }
        });

        if (countDocs > 0) {
            req.flash('error_msg', `Impossible de supprimer ce client : ${countDocs} document(s) lui sont associé(s). Vous pouvez le désactiver à la place.`);
            return res.redirect('/clients');
        }

        await prisma.client.delete({
            where: { id_client: id }
        });
        req.flash('success_msg', 'Client supprimé avec succès.');
    } catch (error) {
        console.error('Erreur deleteClient:', error);
        req.flash('error_msg', 'Impossible de supprimer ce client.');
    }
    res.redirect('/clients');
};

// ==========================================
// FICHE CLIENT DÉTAILLÉE
// ==========================================
exports.getClientDetail = async (req, res) => {
    try {
        const id = parseInt(req.params.id);
        const client = await prisma.client.findUnique({
            where: { id_client: id }
        });

        if (!client) {
            req.flash('error_msg', 'Client introuvable.');
            return res.redirect('/clients');
        }

        // Documents du client (proformas et factures)
        const documents = await prisma.document.findMany({
            where: { id_client: id },
            orderBy: { date_document: 'desc' },
            include: { utilisateur: true }
        });

        // Paiements du client (via ses documents)
        const paiements = await prisma.paiement.findMany({
            where: {
                document: { id_client: id }
            },
            include: {
                mode_paiement: true,
                document: { select: { numero: true, type_document: true } }
            },
            orderBy: { date_paiement: 'desc' }
        });

        // Calcul du solde dû :
        // Total factures non annulées - Total paiements
        const facturesResult = await prisma.document.aggregate({
            where: {
                id_client: id,
                type_document: 'facture',
                statut: { not: 'annule' }
            },
            _sum: { montant_net: true }
        });

        const paiementsResult = await prisma.paiement.aggregate({
            where: {
                document: {
                    id_client: id,
                    type_document: 'facture',
                    statut: { not: 'annule' }
                }
            },
            _sum: { montant: true }
        });

        const totalFactures = parseFloat(facturesResult._sum.montant_net || 0);
        const totalPaiements = parseFloat(paiementsResult._sum.montant || 0);
        const soldeDu = totalFactures - totalPaiements;

        res.render('clients/detail', {
            title: `Client : ${client.nom}`,
            client,
            documents,
            paiements,
            totalFactures,
            totalPaiements,
            soldeDu
        });
    } catch (error) {
        console.error('Erreur getClientDetail:', error);
        req.flash('error_msg', 'Erreur lors du chargement de la fiche client.');
        res.redirect('/clients');
    }
};

// ==========================================
// API : Solde du client
// ==========================================
exports.apiGetSolde = async (req, res) => {
    try {
        const id = parseInt(req.params.id);

        const facturesResult = await prisma.document.aggregate({
            where: {
                id_client: id,
                type_document: 'facture',
                statut: { not: 'annule' }
            },
            _sum: { montant_net: true }
        });

        const paiementsResult = await prisma.paiement.aggregate({
            where: {
                document: {
                    id_client: id,
                    type_document: 'facture',
                    statut: { not: 'annule' }
                }
            },
            _sum: { montant: true }
        });

        const totalFactures = parseFloat(facturesResult._sum.montant_net || 0);
        const totalPaiements = parseFloat(paiementsResult._sum.montant || 0);

        res.json({
            id_client: id,
            total_factures: totalFactures,
            total_paiements: totalPaiements,
            solde_du: totalFactures - totalPaiements
        });
    } catch (error) {
        res.status(500).json({ error: 'Erreur serveur.' });
    }
};

// ==========================================
// API : Recherche instantanée
// ==========================================
exports.apiSearchClients = async (req, res) => {
    try {
        const q = req.query.q || '';
        const clients = await prisma.client.findMany({
            where: {
                actif: true,
                OR: [
                    { nom: { contains: q } },
                    { code: { contains: q } },
                    { telephone: { contains: q } }
                ]
            },
            take: 10,
            orderBy: { nom: 'asc' }
        });
        res.json(clients);
    } catch (error) {
        res.status(500).json({ error: 'Erreur serveur.' });
    }
};
