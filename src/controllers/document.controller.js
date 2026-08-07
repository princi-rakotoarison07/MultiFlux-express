const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const documentService = require('../services/document.service');

// Helper BigInt serializer
const serialize = (data) => JSON.parse(JSON.stringify(data, (key, value) =>
    typeof value === 'bigint' ? value.toString() : value
));

// ==========================================
// LISTES
// ==========================================
exports.getProformas = async (req, res) => {
    try {
        const documents = await prisma.document.findMany({
            where: { type_document: 'proforma' },
            include: { client: true, utilisateur: true },
            orderBy: { date_document: 'desc' }
        });

        res.render('documents/list', {
            title: 'Proformas',
            type_document: 'proforma',
            documents: serialize(documents)
        });
    } catch (error) {
        console.error('Erreur getProformas:', error);
        req.flash('error_msg', 'Erreur lors du chargement des proformas.');
        res.redirect('/dashboard');
    }
};

exports.getFactures = async (req, res) => {
    try {
        const documents = await prisma.document.findMany({
            where: { type_document: 'facture' },
            include: {
                client: true,
                utilisateur: true,
                paiements: { select: { montant: true } }
            },
            orderBy: { date_document: 'desc' }
        });

        // Calculate solde dû for each facture
        const docsWithSolde = documents.map(doc => {
            const totalPaye = doc.paiements.reduce((s, p) => s + parseFloat(p.montant), 0);
            return {
                ...serialize(doc),
                totalPaye,
                soldeDu: parseFloat(doc.montant_net) - totalPaye
            };
        });

        res.render('documents/list', {
            title: 'Factures',
            type_document: 'facture',
            documents: docsWithSolde
        });
    } catch (error) {
        console.error('Erreur getFactures:', error);
        req.flash('error_msg', 'Erreur lors du chargement des factures.');
        res.redirect('/dashboard');
    }
};

// ==========================================
// CREATION
// ==========================================
exports.getCreateDocument = async (req, res) => {
    try {
        const type_document = req.query.type || 'proforma';

        const clients = await prisma.client.findMany({
            where: { actif: true },
            orderBy: { nom: 'asc' }
        });

        const articles = await prisma.article.findMany({
            where: { actif: true },
            include: {
                tarifs: {
                    where: { date_fin: null },
                    take: 1
                }
            },
            orderBy: { nom: 'asc' }
        });

        res.render('documents/form', {
            title: type_document === 'proforma' ? 'Nouveau Proforma' : 'Nouvelle Facture',
            type_document,
            clients,
            articles: serialize(articles),
            document: null
        });
    } catch (error) {
        console.error('Erreur getCreateDocument:', error);
        req.flash('error_msg', 'Erreur lors du chargement du formulaire.');
        res.redirect('/documents/proformas');
    }
};

exports.postCreateDocument = async (req, res) => {
    const { type_document, id_client, date_document, date_echeance, commentaire,
        type_reduction_globale, valeur_reduction_globale } = req.body;

    try {
        // Parse lignes from form
        const lignes = [];
        if (req.body.lignes && Array.isArray(req.body.lignes)) {
            for (const l of req.body.lignes) {
                if (l.id_article && l.quantite && l.prix_unitaire_applique) {
                    lignes.push({
                        id_article: parseInt(l.id_article),
                        id_tarif: l.id_tarif ? parseInt(l.id_tarif) : null,
                        quantite: parseFloat(l.quantite),
                        prix_unitaire_applique: parseFloat(l.prix_unitaire_applique),
                        type_reduction_ligne: l.type_reduction_ligne || 'aucune',
                        valeur_reduction_ligne: parseFloat(l.valeur_reduction_ligne) || 0
                    });
                }
            }
        }

        if (lignes.length === 0) {
            req.flash('error_msg', 'Le document doit comporter au moins une ligne.');
            return res.redirect(`/documents/create?type=${type_document}`);
        }

        // Server-side recalculation
        const calcul = documentService.calculerMontants(
            lignes,
            type_reduction_globale || 'aucune',
            parseFloat(valeur_reduction_globale) || 0
        );

        const numero = await documentService.genererNumero(type_document);

        await prisma.$transaction(async (tx) => {
            const doc = await tx.document.create({
                data: {
                    numero,
                    type_document,
                    id_client: id_client ? parseInt(id_client) : null,
                    id_utilisateur: req.session.user.id_utilisateur,
                    date_document: new Date(date_document),
                    date_echeance: date_echeance ? new Date(date_echeance) : null,
                    statut: 'brouillon',
                    type_reduction_globale: type_reduction_globale || 'aucune',
                    valeur_reduction_globale: parseFloat(valeur_reduction_globale) || 0,
                    montant_brut: calcul.montant_brut,
                    montant_remise: calcul.montant_remise,
                    montant_net: calcul.montant_net,
                    commentaire: commentaire || null
                }
            });

            // Insert lignes
            for (const ligne of calcul.lignesCalculees) {
                await tx.documentLigne.create({
                    data: {
                        id_document: doc.id_document,
                        id_article: ligne.id_article,
                        id_tarif: ligne.id_tarif,
                        quantite: ligne.quantite,
                        prix_unitaire_applique: ligne.prix_unitaire_applique,
                        type_reduction_ligne: ligne.type_reduction_ligne,
                        valeur_reduction_ligne: ligne.valeur_reduction_ligne,
                        montant_ligne: ligne.montant_ligne,
                        ordre_affichage: ligne.ordre_affichage
                    }
                });
            }
        });

        req.flash('success_msg', `${type_document === 'proforma' ? 'Proforma' : 'Facture'} ${numero} créé(e) avec succès.`);
        res.redirect(type_document === 'proforma' ? '/documents/proformas' : '/documents/factures');
    } catch (error) {
        console.error('Erreur postCreateDocument:', error);
        req.flash('error_msg', 'Erreur lors de la création du document.');
        res.redirect(`/documents/create?type=${type_document}`);
    }
};

// ==========================================
// EDITION
// ==========================================
exports.getEditDocument = async (req, res) => {
    try {
        const id = BigInt(req.params.id);
        const document = await prisma.document.findUnique({
            where: { id_document: id },
            include: {
                client: true,
                lignes: {
                    include: { article: true }
                }
            }
        });

        if (!document) {
            req.flash('error_msg', 'Document introuvable.');
            return res.redirect('/dashboard');
        }

        if (document.statut !== 'brouillon') {
            req.flash('error_msg', 'Seuls les documents en brouillon peuvent être modifiés.');
            return res.redirect(`/documents/${id}`);
        }

        const clients = await prisma.client.findMany({
            where: { actif: true },
            orderBy: { nom: 'asc' }
        });

        const articles = await prisma.article.findMany({
            where: { actif: true },
            include: {
                tarifs: {
                    where: { date_fin: null },
                    take: 1
                }
            },
            orderBy: { nom: 'asc' }
        });

        res.render('documents/form', {
            title: `Modifier ${document.type_document === 'proforma' ? 'Proforma' : 'Facture'} ${document.numero}`,
            type_document: document.type_document,
            clients,
            articles: serialize(articles),
            document: serialize(document)
        });
    } catch (error) {
        console.error('Erreur getEditDocument:', error);
        req.flash('error_msg', 'Erreur lors du chargement de l\'édition.');
        res.redirect(`/documents/${req.params.id}`);
    }
};

exports.postEditDocument = async (req, res) => {
    const id = BigInt(req.params.id);
    const { id_client, date_document, date_echeance, commentaire, type_reduction_globale, valeur_reduction_globale } = req.body;

    try {
        const doc_exist = await prisma.document.findUnique({ where: { id_document: id } });
        if (!doc_exist || doc_exist.statut !== 'brouillon') {
            throw new Error("Document invalide ou n'est plus modifiable.");
        }

        const lignes = [];
        if (req.body.lignes && Array.isArray(req.body.lignes)) {
            for (const l of req.body.lignes) {
                if (l.id_article && l.quantite && l.prix_unitaire_applique) {
                    lignes.push({
                        id_article: parseInt(l.id_article),
                        id_tarif: l.id_tarif ? parseInt(l.id_tarif) : null,
                        quantite: parseFloat(l.quantite),
                        prix_unitaire_applique: parseFloat(l.prix_unitaire_applique),
                        type_reduction_ligne: l.type_reduction_ligne || 'aucune',
                        valeur_reduction_ligne: parseFloat(l.valeur_reduction_ligne) || 0
                    });
                }
            }
        }

        if (lignes.length === 0) {
            req.flash('error_msg', 'Le document doit comporter au moins une ligne.');
            return res.redirect(`/documents/${id}/edit`);
        }

        const calcul = documentService.calculerMontants(lignes, type_reduction_globale || 'aucune', parseFloat(valeur_reduction_globale) || 0);

        await prisma.$transaction(async (tx) => {
            await tx.document.update({
                where: { id_document: id },
                data: {
                    id_client: id_client ? parseInt(id_client) : null,
                    date_document: new Date(date_document),
                    date_echeance: date_echeance ? new Date(date_echeance) : null,
                    type_reduction_globale: type_reduction_globale || 'aucune',
                    valeur_reduction_globale: parseFloat(valeur_reduction_globale) || 0,
                    montant_brut: calcul.montant_brut,
                    montant_remise: calcul.montant_remise,
                    montant_net: calcul.montant_net,
                    commentaire: commentaire || null
                }
            });

            await tx.documentLigne.deleteMany({ where: { id_document: id } });

            for (const ligne of calcul.lignesCalculees) {
                await tx.documentLigne.create({
                    data: {
                        id_document: id,
                        id_article: ligne.id_article,
                        id_tarif: ligne.id_tarif,
                        quantite: ligne.quantite,
                        prix_unitaire_applique: ligne.prix_unitaire_applique,
                        type_reduction_ligne: ligne.type_reduction_ligne,
                        valeur_reduction_ligne: ligne.valeur_reduction_ligne,
                        montant_ligne: ligne.montant_ligne,
                        ordre_affichage: ligne.ordre_affichage
                    }
                });
            }
        });

        req.flash('success_msg', 'Document modifié avec succès.');
        res.redirect(`/documents/${id}`);
    } catch (error) {
        console.error('Erreur postEditDocument:', error);
        req.flash('error_msg', error.message || 'Erreur lors de la modification.');
        res.redirect(`/documents/${id}/edit`);
    }
};

// ==========================================
// DÉTAIL DU DOCUMENT
// ==========================================
exports.getDocumentDetail = async (req, res) => {
    try {
        const id = BigInt(req.params.id);

        const doc = await prisma.document.findUnique({
            where: { id_document: id },
            include: {
                client: true,
                utilisateur: true,
                parent_document: true,
                documents_fils: true,
                lignes: {
                    include: { article: true, tarif: true },
                    orderBy: { ordre_affichage: 'asc' }
                },
                paiements: {
                    include: { mode_paiement: true, utilisateur: true },
                    orderBy: { date_paiement: 'desc' }
                }
            }
        });

        if (!doc) {
            req.flash('error_msg', 'Document introuvable.');
            return res.redirect('/documents/proformas');
        }

        // Calcul du total payé et solde restant
        const totalPaye = doc.paiements.reduce((s, p) => s + parseFloat(p.montant), 0);
        const soldeDu = parseFloat(doc.montant_net) - totalPaye;

        // Modes de paiement pour le formulaire
        const modesPaiement = await prisma.modePaiement.findMany({
            where: { actif: true },
            orderBy: { libelle: 'asc' }
        });

        res.render('documents/detail', {
            title: `${doc.type_document === 'proforma' ? 'Proforma' : 'Facture'} ${doc.numero}`,
            doc: serialize(doc),
            totalPaye,
            soldeDu,
            modesPaiement
        });
    } catch (error) {
        console.error('Erreur getDocumentDetail:', error);
        req.flash('error_msg', 'Erreur lors du chargement du document.');
        res.redirect('/documents/proformas');
    }
};

// ==========================================
// CONVERTIR PROFORMA → FACTURE
// ==========================================
exports.postConvertir = async (req, res) => {
    const id = req.params.id;
    try {
        const source = await prisma.document.findUnique({
            where: { id_document: BigInt(id) },
            include: { lignes: true }
        });

        if (!source || source.type_document !== 'proforma') {
            req.flash('error_msg', 'Document source invalide. Seul un proforma peut être converti.');
            return res.redirect(`/documents/${id}`);
        }

        if (source.statut === 'annule') {
            req.flash('error_msg', 'Ce proforma est annulé et ne peut pas être converti.');
            return res.redirect(`/documents/${id}`);
        }

        const numero = await documentService.genererNumero('facture');

        await prisma.$transaction(async (tx) => {
            const facture = await tx.document.create({
                data: {
                    numero,
                    type_document: 'facture',
                    id_document_origine: source.id_document,
                    id_client: source.id_client,
                    id_utilisateur: req.session.user.id_utilisateur,
                    date_document: new Date(),
                    date_echeance: source.date_echeance,
                    statut: 'brouillon',
                    type_reduction_globale: source.type_reduction_globale,
                    valeur_reduction_globale: source.valeur_reduction_globale,
                    montant_brut: source.montant_brut,
                    montant_remise: source.montant_remise,
                    montant_net: source.montant_net,
                    commentaire: source.commentaire
                }
            });

            // Dupliquer les lignes
            for (const ligne of source.lignes) {
                await tx.documentLigne.create({
                    data: {
                        id_document: facture.id_document,
                        id_article: ligne.id_article,
                        id_tarif: ligne.id_tarif,
                        quantite: ligne.quantite,
                        prix_unitaire_applique: ligne.prix_unitaire_applique,
                        type_reduction_ligne: ligne.type_reduction_ligne,
                        valeur_reduction_ligne: ligne.valeur_reduction_ligne,
                        montant_ligne: ligne.montant_ligne,
                        ordre_affichage: ligne.ordre_affichage
                    }
                });
            }
        });

        req.flash('success_msg', `Facture ${numero} générée depuis le proforma ${source.numero}.`);
        res.redirect('/documents/factures');
    } catch (error) {
        console.error('Erreur postConvertir:', error);
        req.flash('error_msg', error.message || 'Erreur lors de la conversion.');
        res.redirect(`/documents/${id}`);
    }
};

// ==========================================
// VALIDER FACTURE (déduction stock)
// ==========================================
exports.postValider = async (req, res) => {
    const id = req.params.id;
    try {
        await documentService.validerFacture(id, req.session.user.id_utilisateur);
        req.flash('success_msg', 'Facture validée. Le stock a été déduit automatiquement.');
    } catch (error) {
        console.error('Erreur postValider:', error);
        req.flash('error_msg', error.message || 'Erreur lors de la validation.');
    }
    res.redirect(`/documents/${id}`);
};

// ==========================================
// ANNULER
// ==========================================
exports.postAnnuler = async (req, res) => {
    const id = req.params.id;
    try {
        const doc = await prisma.document.findUnique({
            where: { id_document: BigInt(id) }
        });

        if (!doc) throw new Error('Document introuvable.');
        if (['payee', 'partiellement_payee'].includes(doc.statut)) {
            throw new Error('Impossible d\'annuler un document ayant reçu des paiements.');
        }

        await prisma.document.update({
            where: { id_document: BigInt(id) },
            data: { statut: 'annule' }
        });

        req.flash('success_msg', 'Document annulé.');
    } catch (error) {
        console.error('Erreur postAnnuler:', error);
        req.flash('error_msg', error.message || 'Erreur lors de l\'annulation.');
    }
    res.redirect(`/documents/${id}`);
};

// ==========================================
// PAIEMENTS
// ==========================================
exports.postPaiement = async (req, res) => {
    const id_document = req.params.id;
    try {
        const { montant, id_mode_paiement, date_paiement, commentaire } = req.body;
        const montantFloat = parseFloat(montant);

        // Contrôle : ne pas dépasser le solde restant dû
        const doc = await prisma.document.findUnique({
            where: { id_document: BigInt(id_document) }
        });

        if (!doc) throw new Error('Document introuvable.');
        if (doc.type_document !== 'facture') throw new Error('Les paiements ne peuvent être enregistrés que sur les factures.');
        if (!['valide', 'partiellement_payee'].includes(doc.statut)) {
            throw new Error('La facture doit être validée avant de pouvoir recevoir un paiement.');
        }

        const paiementsResult = await prisma.paiement.aggregate({
            where: { id_document: BigInt(id_document) },
            _sum: { montant: true }
        });
        const totalDejaPaye = parseFloat(paiementsResult._sum.montant || 0);
        const soldeRestant = parseFloat(doc.montant_net) - totalDejaPaye;

        if (montantFloat > soldeRestant + 0.01) {
            throw new Error(`Le montant (${montantFloat.toLocaleString('fr-FR')} Ar) dépasse le solde restant dû (${soldeRestant.toLocaleString('fr-FR')} Ar).`);
        }

        await prisma.$transaction(async (tx) => {
            await tx.paiement.create({
                data: {
                    id_document: BigInt(id_document),
                    montant: montantFloat,
                    id_mode_paiement: parseInt(id_mode_paiement),
                    date_paiement: new Date(date_paiement),
                    id_utilisateur: req.session.user.id_utilisateur,
                    commentaire: commentaire || null
                }
            });

            // Recalculate payment status
            await documentService.recalculerStatutPaiement(tx, id_document);
        });

        req.flash('success_msg', 'Paiement enregistré avec succès.');
    } catch (error) {
        console.error('Erreur postPaiement:', error);
        req.flash('error_msg', error.message || 'Erreur lors de l\'enregistrement du paiement.');
    }
    res.redirect(`/documents/${id_document}`);
};

// ==========================================
// API : Prévisualisation impact stock
// ==========================================
exports.apiPreviewStock = async (req, res) => {
    try {
        const impacts = await documentService.previewImpactStock(req.params.id);
        res.json(serialize(impacts));
    } catch (error) {
        console.error('Erreur apiPreviewStock:', error);
        res.status(500).json({ error: 'Erreur serveur' });
    }
};

// ==========================================
// API : Solde du document
// ==========================================
exports.apiGetSolde = async (req, res) => {
    try {
        const id = BigInt(req.params.id);
        const doc = await prisma.document.findUnique({
            where: { id_document: id },
            select: { montant_net: true }
        });
        const paiementsResult = await prisma.paiement.aggregate({
            where: { id_document: id },
            _sum: { montant: true }
        });
        const totalPaye = parseFloat(paiementsResult._sum.montant || 0);
        res.json({
            montant_net: parseFloat(doc.montant_net),
            total_paye: totalPaye,
            solde_du: parseFloat(doc.montant_net) - totalPaye
        });
    } catch (error) {
        res.status(500).json({ error: 'Erreur serveur' });
    }
};
