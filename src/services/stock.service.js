const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

/**
 * Fonction utilitaire partagée pour enregistrer un mouvement de stock.
 * Utilisée par les modules Documents (sortie) et Dépenses (entrée).
 * NE JAMAIS DUPLIQUER CETTE LOGIQUE.
 * 
 * @param {object} tx - Transaction Prisma (ou prisma directement)
 * @param {object} params
 * @param {number} params.id_article
 * @param {'entree'|'sortie'} params.type_mouvement
 * @param {string} params.motif - 'vente', 'achat_approvisionnement', 'ajustement_inventaire', 'perte_casse', 'retour_client', 'retour_fournisseur'
 * @param {number} params.quantite - Toujours positif
 * @param {number|null} params.id_document_ligne
 * @param {number|null} params.id_depense
 * @param {number|null} params.id_utilisateur
 * @param {string|null} params.commentaire
 */
exports.enregistrerMouvement = async (tx, {
    id_article,
    type_mouvement,
    motif,
    quantite,
    id_document_ligne = null,
    id_depense = null,
    id_utilisateur = null,
    commentaire = null
}) => {
    const qte = parseFloat(quantite);
    if (qte <= 0) throw new Error('La quantité doit être strictement positive.');

    // 1. Insérer le mouvement
    await tx.mouvementStock.create({
        data: {
            id_article,
            type_mouvement,
            motif,
            quantite: qte,
            id_document_ligne: id_document_ligne ? BigInt(id_document_ligne) : null,
            id_depense: id_depense || null,
            id_utilisateur: id_utilisateur || null,
            commentaire
        }
    });

    // 2. Mettre à jour le stock
    const delta = type_mouvement === 'entree' ? qte : -qte;

    // Upsert: créer la ligne stock si elle n'existe pas
    await tx.stock.upsert({
        where: { id_article },
        update: {
            quantite_actuelle: { increment: delta }
        },
        create: {
            id_article,
            quantite_actuelle: Math.max(0, delta),
            seuil_alerte: 0
        }
    });
};
