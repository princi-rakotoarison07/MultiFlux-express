const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const stockService = require('./stock.service');

// ==========================================
// NUMÉROTATION AUTO
// ==========================================
/**
 * Génère un numéro de document unique : PRO-2026-0001 ou FAC-2026-0001
 */
exports.genererNumero = async (type_document) => {
    const prefix = type_document === 'proforma' ? 'PRO' : 'FAC';
    const year = new Date().getFullYear();
    const pattern = `${prefix}-${year}-%`;

    // Trouver le dernier numéro de ce type pour cette année
    const last = await prisma.document.findFirst({
        where: {
            numero: { startsWith: `${prefix}-${year}-` }
        },
        orderBy: { numero: 'desc' }
    });

    let nextNum = 1;
    if (last) {
        const parts = last.numero.split('-');
        nextNum = parseInt(parts[2]) + 1;
    }

    return `${prefix}-${year}-${String(nextNum).padStart(4, '0')}`;
};

// ==========================================
// CALCUL SERVEUR (ne jamais faire confiance au frontend seul)
// ==========================================
/**
 * Recalcule les montants d'un document à partir de ses lignes.
 * @param {Array} lignes - [{quantite, prix_unitaire_applique, type_reduction_ligne, valeur_reduction_ligne}]
 * @param {string} type_reduction_globale - 'aucune' | 'montant' | 'pourcentage'
 * @param {number} valeur_reduction_globale
 * @returns {{montant_brut, montant_remise, montant_net, lignesCalculees}}
 */
exports.calculerMontants = (lignes, type_reduction_globale = 'aucune', valeur_reduction_globale = 0) => {
    let montant_brut = 0;
    let total_remise_lignes = 0;

    const lignesCalculees = lignes.map((l, index) => {
        const qte = parseFloat(l.quantite) || 0;
        const pu = parseFloat(l.prix_unitaire_applique) || 0;
        const brut_ligne = qte * pu;

        let remise_ligne = 0;
        const type_red = l.type_reduction_ligne || 'aucune';
        const val_red = parseFloat(l.valeur_reduction_ligne) || 0;

        if (type_red === 'montant') {
            remise_ligne = val_red;
        } else if (type_red === 'pourcentage') {
            remise_ligne = brut_ligne * (val_red / 100);
        }

        const montant_ligne = Math.max(0, brut_ligne - remise_ligne);
        montant_brut += brut_ligne;
        total_remise_lignes += remise_ligne;

        return {
            ...l,
            montant_ligne: Math.round(montant_ligne * 100) / 100,
            ordre_affichage: index + 1
        };
    });

    // Réduction globale
    const subtotal = montant_brut - total_remise_lignes;
    let remise_globale = 0;

    if (type_reduction_globale === 'montant') {
        remise_globale = valeur_reduction_globale;
    } else if (type_reduction_globale === 'pourcentage') {
        remise_globale = subtotal * (valeur_reduction_globale / 100);
    }

    const montant_remise = Math.round((total_remise_lignes + remise_globale) * 100) / 100;
    const montant_net = Math.round(Math.max(0, montant_brut - montant_remise) * 100) / 100;

    return {
        montant_brut: Math.round(montant_brut * 100) / 100,
        montant_remise,
        montant_net,
        lignesCalculees
    };
};

// ==========================================
// VALIDATION FACTURE → DÉDUCTION STOCK
// ==========================================
/**
 * Valide une facture : déduit le stock des composants pour chaque ligne.
 * Transaction critique avec rollback complet.
 */
exports.validerFacture = async (id_document, id_utilisateur) => {
    return await prisma.$transaction(async (tx) => {
        const doc = await tx.document.findUnique({
            where: { id_document: BigInt(id_document) },
            include: {
                lignes: {
                    include: {
                        article: {
                            include: {
                                composants_service: {
                                    include: { consommable: { include: { stock: true } } }
                                }
                            }
                        }
                    }
                }
            }
        });

        if (!doc) throw new Error('Document introuvable.');
        if (doc.type_document !== 'facture') throw new Error('Seules les factures peuvent être validées.');
        if (doc.statut !== 'brouillon') throw new Error('Seul un brouillon peut être validé.');

        // Collecter tous les besoins en stock
        const insuffisances = [];
        const mouvements = [];

        for (const ligne of doc.lignes) {
            const composants = ligne.article.composants_service;
            if (composants.length === 0) continue; // Pas de BOM → rien à déduire

            for (const comp of composants) {
                const qte_necessaire = parseFloat(ligne.quantite) * parseFloat(comp.quantite_consommee);
                const stock_actuel = comp.consommable.stock
                    ? parseFloat(comp.consommable.stock.quantite_actuelle)
                    : 0;

                if (stock_actuel < qte_necessaire) {
                    insuffisances.push({
                        article: comp.consommable.nom,
                        besoin: qte_necessaire,
                        disponible: stock_actuel,
                        unite: comp.consommable.unite_mesure
                    });
                } else {
                    mouvements.push({
                        id_article: comp.id_article_consommable,
                        quantite: qte_necessaire,
                        id_document_ligne: ligne.id_ligne,
                        article_nom: comp.consommable.nom
                    });
                }
            }
        }

        // Si au moins une insuffisance → Rollback
        if (insuffisances.length > 0) {
            const details = insuffisances.map(i =>
                `${i.article}: besoin ${i.besoin} ${i.unite}, disponible ${i.disponible} ${i.unite}`
            ).join('\n');
            throw new Error(`Stock insuffisant :\n${details}`);
        }

        // Exécuter tous les mouvements de stock
        for (const mvt of mouvements) {
            await stockService.enregistrerMouvement(tx, {
                id_article: mvt.id_article,
                type_mouvement: 'sortie',
                motif: 'consommation_prestation',
                quantite: mvt.quantite,
                id_document_ligne: mvt.id_document_ligne,
                id_utilisateur,
                commentaire: `Validation facture ${doc.numero}`
            });
        }

        // Mettre à jour le statut
        await tx.document.update({
            where: { id_document: BigInt(id_document) },
            data: { statut: 'valide' }
        });

        return { success: true, mouvements_count: mouvements.length };
    });
};

// ==========================================
// PRÉVISUALISATION IMPACT STOCK
// ==========================================
exports.previewImpactStock = async (id_document) => {
    const doc = await prisma.document.findUnique({
        where: { id_document: BigInt(id_document) },
        include: {
            lignes: {
                include: {
                    article: {
                        include: {
                            composants_service: {
                                include: { consommable: { include: { stock: true } } }
                            }
                        }
                    }
                }
            }
        }
    });

    if (!doc) return [];

    const impacts = [];
    for (const ligne of doc.lignes) {
        for (const comp of ligne.article.composants_service) {
            const qte_necessaire = parseFloat(ligne.quantite) * parseFloat(comp.quantite_consommee);
            const stock_actuel = comp.consommable.stock
                ? parseFloat(comp.consommable.stock.quantite_actuelle)
                : 0;

            // Aggregate by article
            const existing = impacts.find(i => i.id_article === comp.id_article_consommable);
            if (existing) {
                existing.quantite_necessaire += qte_necessaire;
            } else {
                impacts.push({
                    id_article: comp.id_article_consommable,
                    article: comp.consommable.nom,
                    unite: comp.consommable.unite_mesure,
                    quantite_necessaire: qte_necessaire,
                    stock_actuel,
                    suffisant: stock_actuel >= qte_necessaire
                });
            }
        }
    }

    // Recalculate sufficiency after aggregation
    impacts.forEach(i => {
        i.suffisant = i.stock_actuel >= i.quantite_necessaire;
    });

    return impacts;
};

// ==========================================
// RECALCUL STATUT PAIEMENT
// ==========================================
exports.recalculerStatutPaiement = async (tx, id_document) => {
    const doc = await tx.document.findUnique({
        where: { id_document: BigInt(id_document) },
        select: { montant_net: true, statut: true }
    });

    if (!doc || doc.statut === 'annule') return;

    const result = await tx.paiement.aggregate({
        where: { id_document: BigInt(id_document) },
        _sum: { montant: true }
    });

    const totalPaye = parseFloat(result._sum.montant || 0);
    const montantNet = parseFloat(doc.montant_net);

    let newStatut;
    if (totalPaye >= montantNet) {
        newStatut = 'payee';
    } else if (totalPaye > 0) {
        newStatut = 'partiellement_payee';
    } else {
        // Keep current statut if no payment (could be 'valide' or 'brouillon')
        return;
    }

    await tx.document.update({
        where: { id_document: BigInt(id_document) },
        data: { statut: newStatut }
    });
};
