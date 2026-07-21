const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const stockService = require('../services/stock.service');

// Utility function to generate a document number
const generateDocumentNumber = async (type_document) => {
    const prefix = type_document === 'facture' ? 'FAC' : 'PRO';
    const year = new Date().getFullYear();
    
    const lastDoc = await prisma.document.findFirst({
        where: { 
            type_document,
            numero: { startsWith: `${prefix}-${year}-` }
        },
        orderBy: { numero: 'desc' }
    });

    let sequence = 1;
    if (lastDoc) {
        const lastSeq = parseInt(lastDoc.numero.split('-')[2]);
        if (!isNaN(lastSeq)) {
            sequence = lastSeq + 1;
        }
    }

    const sequenceStr = sequence.toString().padStart(4, '0');
    return `${prefix}-${year}-${sequenceStr}`;
};

// Serialize BigInt safely for JSON / views
const serializeBigInt = (data) => JSON.parse(JSON.stringify(data, (key, value) =>
    typeof value === 'bigint' ? value.toString() : value
));

// ==========================================
// LISTES (PROFORMAS & FACTURES)
// ==========================================
exports.getDocuments = async (req, res) => {
    try {
        const type_document = req.query.type || 'facture';
        if (!['proforma', 'facture'].includes(type_document)) {
            return res.redirect('/documents?type=facture');
        }

        const statut = req.query.statut || '';
        
        const where = { type_document };
        if (statut) where.statut = statut;

        const documents = await prisma.document.findMany({
            where,
            include: {
                client: true,
                utilisateur: { select: { login: true } }
            },
            orderBy: { created_at: 'desc' }
        });

        res.render('documents/index', {
            title: type_document === 'facture' ? 'Factures' : 'Proformas',
            type_document,
            documents: serializeBigInt(documents),
            filterStatut: statut
        });

    } catch (error) {
        console.error('Erreur getDocuments:', error);
        req.flash('error_msg', 'Erreur lors du chargement des documents.');
        res.redirect('/dashboard');
    }
};

// ==========================================
// CREATION UNIFIEE
// ==========================================
exports.getCreateDocument = async (req, res) => {
    try {
        const type_document = req.query.type || 'proforma';
        
        const clients = await prisma.client.findMany({ orderBy: { nom_client: 'asc' } });
        
        // Articles de type service et consommables vendables
        const articles = await prisma.article.findMany({
            where: { actif: true },
            orderBy: { nom: 'asc' }
        });

        res.render('documents/create', {
            title: `Nouveau document (${type_document})`,
            type_document,
            clients,
            articles
        });
    } catch (error) {
        console.error('Erreur getCreateDocument:', error);
        req.flash('error_msg', 'Erreur de chargement du formulaire.');
        res.redirect('/documents?type=facture');
    }
};

exports.postCreateDocument = async (req, res) => {
    try {
        // Le corps de la requête est envoyé en JSON par le frontend
        const { type_document, id_client, date_document, date_echeance, commentaire, lignes, reduction_globale } = req.body;
        const id_utilisateur = req.session.user.id_utilisateur;

        if (!lignes || lignes.length === 0) {
            return res.status(400).json({ error: "Un document doit contenir au moins une ligne." });
        }

        const result = await prisma.$transaction(async (tx) => {
            const numero = await generateDocumentNumber(type_document);

            // 1. Validation and recalculation of lines
            let montant_brut = 0;
            let montant_remise = 0;
            const lignesFormattees = [];

            for (let i = 0; i < lignes.length; i++) {
                const l = lignes[i];
                const qte = parseFloat(l.quantite);
                const pu = parseFloat(l.prix_unitaire_applique);
                const valRed = parseFloat(l.valeur_reduction_ligne) || 0;
                
                let montantLigne = qte * pu;
                let remiseLigne = 0;

                if (l.type_reduction_ligne === 'montant') {
                    remiseLigne = valRed;
                } else if (l.type_reduction_ligne === 'pourcentage') {
                    remiseLigne = montantLigne * (valRed / 100);
                }

                montantLigne -= remiseLigne;
                if (montantLigne < 0) montantLigne = 0;

                montant_brut += (qte * pu);
                montant_remise += remiseLigne;

                lignesFormattees.push({
                    id_article: parseInt(l.id_article),
                    id_tarif: l.id_tarif ? parseInt(l.id_tarif) : null,
                    quantite: qte,
                    prix_unitaire_applique: pu,
                    type_reduction_ligne: l.type_reduction_ligne || 'aucune',
                    valeur_reduction_ligne: valRed,
                    montant_ligne: montantLigne,
                    ordre_affichage: i
                });
            }

            // 2. Global reduction
            let montantNetPre = montant_brut - montant_remise;
            let valRedGlob = parseFloat(reduction_globale.valeur) || 0;
            let remiseGlobale = 0;

            if (reduction_globale.type === 'montant') {
                remiseGlobale = valRedGlob;
            } else if (reduction_globale.type === 'pourcentage') {
                remiseGlobale = montantNetPre * (valRedGlob / 100);
            }

            let montant_net = montantNetPre - remiseGlobale;
            if (montant_net < 0) montant_net = 0;
            montant_remise += remiseGlobale;

            // 3. Create document
            const document = await tx.document.create({
                data: {
                    numero,
                    type_document,
                    id_client: parseInt(id_client),
                    id_utilisateur,
                    date_document: new Date(date_document),
                    date_echeance: date_echeance ? new Date(date_echeance) : null,
                    statut: 'brouillon',
                    type_reduction_globale: reduction_globale.type || 'aucune',
                    valeur_reduction_globale: valRedGlob,
                    montant_brut,
                    montant_remise,
                    montant_net,
                    commentaire,
                    lignes: {
                        create: lignesFormattees
                    }
                },
                include: { lignes: true }
            });

            return document;
        });

        // Answer is expected as JSON
        res.json({ success: true, redirect: `/documents/${result.id_document.toString()}` });
    } catch (error) {
        console.error('Erreur postCreateDocument:', error);
        res.status(500).json({ error: error.message || 'Erreur lors de la création du document.' });
    }
};

// ==========================================
// DETAIL DOCUMENT
// ==========================================
exports.getDocumentDetail = async (req, res) => {
    try {
        const id = BigInt(req.params.id);
        
        const document = await prisma.document.findUnique({
            where: { id_document: id },
            include: {
                client: true,
                utilisateur: { select: { login: true } },
                parent_document: { select: { numero: true } },
                lignes: {
                    include: { article: true },
                    orderBy: { ordre_affichage: 'asc' }
                },
                paiements: {
                    include: { mode_paiement: true },
                    orderBy: { date_paiement: 'desc' }
                }
            }
        });

        if (!document) {
            req.flash('error_msg', 'Document introuvable.');
            return res.redirect('/documents?type=facture');
        }

        // Calculate solde if facture
        let solde_du = parseFloat(document.montant_net);
        if (document.type_document === 'facture') {
            const totalPaye = document.paiements.reduce((sum, p) => sum + parseFloat(p.montant), 0);
            solde_du = parseFloat(document.montant_net) - totalPaye;
        }

        const modesPaiement = await prisma.modePaiement.findMany({ where: { actif: true } });

        res.render('documents/detail', {
            title: `Détail : ${document.numero}`,
            document: serializeBigInt(document),
            solde_du,
            modesPaiement
        });

    } catch (error) {
        console.error('Erreur getDocumentDetail:', error);
        req.flash('error_msg', 'Erreur de chargement des détails.');
        res.redirect('/documents?type=facture');
    }
};

// ==========================================
// TRANSFORMATION PROFORMA -> FACTURE
// ==========================================
exports.postConvertirFacture = async (req, res) => {
    try {
        const id_proforma = BigInt(req.params.id);
        const id_utilisateur = req.session.user.id_utilisateur;

        const newDoc = await prisma.$transaction(async (tx) => {
            const proforma = await tx.document.findUnique({
                where: { id_document: id_proforma },
                include: { lignes: true }
            });

            if (!proforma || proforma.type_document !== 'proforma') {
                throw new Error("Ce document n'est pas un proforma valide.");
            }

            const numero = await generateDocumentNumber('facture');

            const lignesCreate = proforma.lignes.map(l => ({
                id_article: l.id_article,
                id_tarif: l.id_tarif,
                quantite: l.quantite,
                prix_unitaire_applique: l.prix_unitaire_applique,
                type_reduction_ligne: l.type_reduction_ligne,
                valeur_reduction_ligne: l.valeur_reduction_ligne,
                montant_ligne: l.montant_ligne,
                ordre_affichage: l.ordre_affichage
            }));

            const facture = await tx.document.create({
                data: {
                    numero,
                    type_document: 'facture',
                    id_document_origine: id_proforma,
                    id_client: proforma.id_client,
                    id_utilisateur,
                    date_document: new Date(),
                    statut: 'brouillon',
                    type_reduction_globale: proforma.type_reduction_globale,
                    valeur_reduction_globale: proforma.valeur_reduction_globale,
                    montant_brut: proforma.montant_brut,
                    montant_remise: proforma.montant_remise,
                    montant_net: proforma.montant_net,
                    commentaire: proforma.commentaire,
                    lignes: { create: lignesCreate }
                }
            });

            // Note: On change the proforma status to avoid multi-conversion? (Optional, could set to 'converti')
            await tx.document.update({
                where: { id_document: id_proforma },
                data: { statut: 'valide' } // Keep valid, or custom state
            });

            return facture;
        });

        req.flash('success_msg', 'Proforma converti en facture avec succès.');
        res.redirect(`/documents/${newDoc.id_document.toString()}`);

    } catch (error) {
        console.error('Erreur postConvertirFacture:', error);
        req.flash('error_msg', error.message || 'Erreur de conversion.');
        res.redirect('back');
    }
};

// ==========================================
// VALIDATION FACTURE & STOCK
// ==========================================
exports.postValiderFacture = async (req, res) => {
    try {
        const id_facture = BigInt(req.params.id);
        const id_utilisateur = req.session.user.id_utilisateur;

        await prisma.$transaction(async (tx) => {
            const facture = await tx.document.findUnique({
                where: { id_document: id_facture },
                include: { 
                    lignes: {
                        include: {
                            article: true
                        }
                    }
                }
            });

            if (facture.statut !== 'brouillon') {
                throw new Error("Seule une facture en brouillon peut être validée.");
            }

            // Pour chaque ligne de la facture
            for (const ligne of facture.lignes) {
                // Si l'article lui-même gère le stock (ex: vente directe de consommable)
                if (ligne.article.gere_stock) {
                    // Check stock
                    const stock = await tx.stock.findUnique({ where: { id_article: ligne.id_article } });
                    if (!stock || parseFloat(stock.quantite_actuelle) < parseFloat(ligne.quantite)) {
                        throw new Error(`Stock insuffisant pour l'article : ${ligne.article.nom}`);
                    }
                    // Sortie stock
                    await stockService.enregistrerMouvement(tx, {
                        id_article: ligne.id_article,
                        type_mouvement: 'sortie',
                        motif: 'vente',
                        quantite: parseFloat(ligne.quantite),
                        id_document_ligne: ligne.id_ligne,
                        id_utilisateur
                    });
                }

                // Si c'est un service, on regarde la nomenclature (BOM)
                if (ligne.article.type_article === 'service') {
                    const composants = await tx.articleComposant.findMany({
                        where: { id_article_service: ligne.id_article },
                        include: { consommable: true }
                    });

                    for (const comp of composants) {
                        const qte_a_deduire = parseFloat(ligne.quantite) * parseFloat(comp.quantite_consommee);
                        
                        const stockCons = await tx.stock.findUnique({ where: { id_article: comp.id_article_consommable } });
                        if (!stockCons || parseFloat(stockCons.quantite_actuelle) < qte_a_deduire) {
                            throw new Error(`Stock insuffisant en composant : ${comp.consommable.nom} (requis: ${qte_a_deduire} pour le service ${ligne.article.nom})`);
                        }

                        await stockService.enregistrerMouvement(tx, {
                            id_article: comp.id_article_consommable,
                            type_mouvement: 'sortie',
                            motif: 'consommation_prestation',
                            quantite: qte_a_deduire,
                            id_document_ligne: ligne.id_ligne,
                            id_utilisateur
                        });
                    }
                }
            }

            // Valider la facture
            await tx.document.update({
                where: { id_document: id_facture },
                data: { statut: 'valide' }
            });
        });

        req.flash('success_msg', 'Facture validée avec succès. Le stock a été déduit.');
        res.redirect(`/documents/${id_facture.toString()}`);
    } catch (error) {
        console.error('Erreur postValiderFacture:', error);
        req.flash('error_msg', error.message || 'Erreur lors de la validation.');
        res.redirect('back');
    }
};

// ==========================================
// PAIEMENTS
// ==========================================
exports.postAddPaiement = async (req, res) => {
    try {
        const id_document = BigInt(req.params.id);
        const { montant, id_mode_paiement, date_paiement, reference } = req.body;
        const montantPaiement = parseFloat(montant);
        const id_utilisateur = req.session.user.id_utilisateur;

        await prisma.$transaction(async (tx) => {
            const facture = await tx.document.findUnique({
                where: { id_document },
                include: { paiements: true }
            });

            if (facture.statut === 'brouillon' || facture.statut === 'annule') {
                throw new Error("Paiement impossible sur ce statut de document.");
            }

            const totalDejaPaye = facture.paiements.reduce((sum, p) => sum + parseFloat(p.montant), 0);
            const solde = parseFloat(facture.montant_net) - totalDejaPaye;

            if (montantPaiement > solde + 0.01) { // 0.01 for float margin
                throw new Error("Le montant du paiement ne peut pas dépasser le solde dû.");
            }

            await tx.paiement.create({
                data: {
                    id_document,
                    id_mode_paiement: parseInt(id_mode_paiement),
                    montant: montantPaiement,
                    date_paiement: new Date(date_paiement),
                    commentaire: reference || null,
                    id_utilisateur
                }
            });

            const nouveauTotal = totalDejaPaye + montantPaiement;
            let nouveauStatut = facture.statut;

            // Update status automatically
            if (nouveauTotal >= parseFloat(facture.montant_net) - 0.01) {
                nouveauStatut = 'payee';
            } else if (nouveauTotal > 0) {
                nouveauStatut = 'partiellement_payee';
            }

            if (nouveauStatut !== facture.statut) {
                await tx.document.update({
                    where: { id_document },
                    data: { statut: nouveauStatut }
                });
            }
        });

        req.flash('success_msg', 'Paiement enregistré avec succès.');
        res.redirect(`/documents/${id_document.toString()}`);
    } catch (error) {
        console.error('Erreur postAddPaiement:', error);
        req.flash('error_msg', error.message || 'Erreur lors de l\'enregistrement du paiement.');
        res.redirect('back');
    }
};
