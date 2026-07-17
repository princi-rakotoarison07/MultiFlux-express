-- =====================================================================
-- BASE DE DONNÉES : GESTION MULTISERVICE (PME/TPE de services)
-- SGBD : MySQL 8.0.16+ (nécessaire pour le support des CHECK CONSTRAINTS)
-- Moteur : InnoDB / Charset : utf8mb4
-- Aucun trigger : la logique de déduction de stock, de calcul des
-- montants de lignes et de mise à jour de `stock` est gérée par la
-- couche applicative (voir commentaires "LOGIQUE APPLICATIVE" ci-dessous).
-- =====================================================================

CREATE DATABASE IF NOT EXISTS gestion_multiservice
    CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE gestion_multiservice;

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 1;

-- ---------------------------------------------------------------------
-- 0. ROLES
-- ---------------------------------------------------------------------
CREATE TABLE roles (
    id_role         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    code            VARCHAR(30)     NOT NULL,
    libelle         VARCHAR(100)    NOT NULL,
    UNIQUE KEY uq_role_code (code)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 1. UTILISATEURS
-- Trace qui effectue chaque opération (vente, dépense, ajustement stock)
-- ---------------------------------------------------------------------
CREATE TABLE utilisateurs (
    id_utilisateur      INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    nom_utilisateur      VARCHAR(100)    NOT NULL,
    login                VARCHAR(50)     NOT NULL,
    mot_de_passe_hash    VARCHAR(255)    NOT NULL,
    id_role              INT UNSIGNED    NOT NULL,
    actif                TINYINT(1)      NOT NULL DEFAULT 1,
    created_at           TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_utilisateurs_login (login),
    KEY idx_utilisateur_role (id_role),
    CONSTRAINT fk_utilisateur_role
        FOREIGN KEY (id_role) REFERENCES roles (id_role)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 2. CATEGORIES_ARTICLE
-- Regroupe les articles par famille (Saisie, Impression, Photo, Papier...)
-- Permet d'étendre le catalogue sans modifier la structure des tables.
-- ---------------------------------------------------------------------
CREATE TABLE categories_article (
    id_categorie     INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    code             VARCHAR(30)     NOT NULL,
    libelle          VARCHAR(100)    NOT NULL,
    type_categorie   ENUM('service','produit') NOT NULL
        COMMENT 'service = prestation vendue au client ; produit = consommable/matériel géré en stock',
    description      VARCHAR(255)    NULL,
    actif            TINYINT(1)      NOT NULL DEFAULT 1,
    UNIQUE KEY uq_categorie_code (code)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 3. ARTICLES
-- Table réutilisable unique pour PRESTATIONS et CONSOMMABLES/PRODUITS.
-- id_article_parent gère les sous-types (Photo -> Manasa / Maka-pic,
-- Photocopie -> Noir&Blanc / Couleur) sans multiplier les tables.
-- ---------------------------------------------------------------------
CREATE TABLE articles (
    id_article           INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    id_categorie         INT UNSIGNED    NOT NULL,
    id_article_parent    INT UNSIGNED    NULL
        COMMENT 'Auto-référence pour les sous-types (ex: Photo -> Manasa)',
    code                 VARCHAR(30)     NOT NULL,
    nom                  VARCHAR(150)    NOT NULL,
    type_article         ENUM('service','consommable','produit_divers') NOT NULL,
    unite_mesure         VARCHAR(20)     NOT NULL DEFAULT 'unite'
        COMMENT 'ex: feuille, ml, piece, ramette, cartouche',
    gere_stock           TINYINT(1)      NOT NULL DEFAULT 0
        COMMENT '1 si l''article fait l''objet d''un suivi de stock (consommables)',
    description          VARCHAR(255)    NULL,
    actif                TINYINT(1)      NOT NULL DEFAULT 1,
    created_at           TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_article_code (code),
    KEY idx_article_categorie (id_categorie),
    KEY idx_article_parent (id_article_parent),
    KEY idx_article_type (type_article),
    CONSTRAINT fk_article_categorie
        FOREIGN KEY (id_categorie) REFERENCES categories_article (id_categorie)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_article_parent
        FOREIGN KEY (id_article_parent) REFERENCES articles (id_article)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 4. ARTICLES_COMPOSANTS (nomenclature / BOM)
-- Définit ce qu'une prestation "service" consomme comme consommables.
-- Ex: 1x "Photo Manasa" consomme 1 feuille "Papier Photo A6" + 2ml "Encre".
-- Sert de base au calcul automatique des sorties de stock (traçabilité).
-- ---------------------------------------------------------------------
CREATE TABLE articles_composants (
    id_composant             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    id_article_service       INT UNSIGNED    NOT NULL,
    id_article_consommable   INT UNSIGNED    NOT NULL,
    quantite_consommee       DECIMAL(12,3)   NOT NULL,
    UNIQUE KEY uq_composant (id_article_service, id_article_consommable),
    KEY idx_composant_consommable (id_article_consommable),
    CONSTRAINT fk_composant_service
        FOREIGN KEY (id_article_service) REFERENCES articles (id_article)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_composant_consommable
        FOREIGN KEY (id_article_consommable) REFERENCES articles (id_article)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 5. TARIFS
-- Historique des prix par article (une prestation peut changer de prix
-- dans le temps). date_fin NULL = tarif actuellement actif.
-- ---------------------------------------------------------------------
CREATE TABLE tarifs (
    id_tarif         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    id_article       INT UNSIGNED    NOT NULL,
    prix_unitaire    DECIMAL(12,2)   NOT NULL,
    date_debut       DATE            NOT NULL,
    date_fin         DATE            NULL,
    id_utilisateur   INT UNSIGNED    NULL,
    created_at       TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_tarif_article_debut (id_article, date_debut),
    KEY idx_tarif_article_periode (id_article, date_debut, date_fin),
    CONSTRAINT fk_tarif_article
        FOREIGN KEY (id_article) REFERENCES articles (id_article)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_tarif_utilisateur
        FOREIGN KEY (id_utilisateur) REFERENCES utilisateurs (id_utilisateur)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 6. CLIENTS
-- ---------------------------------------------------------------------
CREATE TABLE clients (
    id_client       INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    code            VARCHAR(20)     NULL,
    nom             VARCHAR(150)    NOT NULL,
    telephone       VARCHAR(30)     NULL,
    email           VARCHAR(150)    NULL,
    adresse         VARCHAR(255)    NULL,
    actif           TINYINT(1)      NOT NULL DEFAULT 1,
    created_at      TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_client_code (code),
    KEY idx_client_nom (nom),
    KEY idx_client_telephone (telephone)
) ENGINE=InnoDB;



-- ---------------------------------------------------------------------
-- 8. STOCK
-- Niveau de stock courant, un enregistrement par article "gere_stock=1".
-- Mis à jour par l'application à chaque mouvement (pas de trigger).
-- ---------------------------------------------------------------------
CREATE TABLE stock (
    id_stock            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    id_article          INT UNSIGNED    NOT NULL,
    quantite_actuelle   DECIMAL(12,3)   NOT NULL DEFAULT 0,
    seuil_alerte        DECIMAL(12,3)   NOT NULL DEFAULT 0,
    date_derniere_maj   TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP
                                         ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_stock_article (id_article),
    CONSTRAINT fk_stock_article
        FOREIGN KEY (id_article) REFERENCES articles (id_article)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 9. CATEGORIES_DEPENSE
-- (Papier, Encre, Entretien/Réparation, Dépense diverse, Dépense familiale)
-- ---------------------------------------------------------------------
CREATE TABLE categories_depense (
    id_categorie_depense    INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    code                    VARCHAR(30)     NOT NULL,
    libelle                 VARCHAR(100)    NOT NULL,
    necessite_article       TINYINT(1)      NOT NULL DEFAULT 0
        COMMENT '1 si la dépense doit obligatoirement référencer un article de stock (ex: achat papier)',
    UNIQUE KEY uq_categorie_depense_code (code)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 10. DEPENSES
-- Couvre : achats de consommables, entretien/réparation, dépenses
-- diverses ou familiales. id_article est NULL pour les dépenses qui
-- n'affectent pas le stock (ex: dépense familiale).
-- ---------------------------------------------------------------------
CREATE TABLE depenses (
    id_depense              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    id_categorie_depense    INT UNSIGNED    NOT NULL,

    id_article              INT UNSIGNED    NULL
        COMMENT 'Renseigné uniquement si la dépense est un achat de consommable (déclenche un mouvement de stock côté application)',
    quantite                DECIMAL(12,3)   NULL,
    prix_unitaire            DECIMAL(12,2)   NULL,
    montant                 DECIMAL(12,2)   NOT NULL,
    date_depense             DATE            NOT NULL,
    id_utilisateur          INT UNSIGNED    NULL,
    description              VARCHAR(255)    NULL,
    created_at               TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_depense_categorie (id_categorie_depense),
    KEY idx_depense_date (date_depense),

    KEY idx_depense_article (id_article),
    CONSTRAINT fk_depense_categorie
        FOREIGN KEY (id_categorie_depense) REFERENCES categories_depense (id_categorie_depense)
        ON UPDATE CASCADE ON DELETE RESTRICT,

    CONSTRAINT fk_depense_article
        FOREIGN KEY (id_article) REFERENCES articles (id_article)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_depense_utilisateur
        FOREIGN KEY (id_utilisateur) REFERENCES utilisateurs (id_utilisateur)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 11. DOCUMENTS
-- Table unifiée PROFORMA / FACTURE (réutilisabilité : mêmes lignes,
-- même logique de réduction). id_document_origine trace la
-- transformation d'un proforma en facture.
-- ---------------------------------------------------------------------
CREATE TABLE documents (
    id_document                   BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    numero                        VARCHAR(30)     NOT NULL,
    type_document                 ENUM('proforma','facture') NOT NULL,
    id_document_origine           BIGINT UNSIGNED NULL
        COMMENT 'Référence au proforma dont est issue la facture, le cas échéant',
    id_client                     INT UNSIGNED    NOT NULL,
    id_utilisateur                INT UNSIGNED    NULL,
    date_document                 DATE            NOT NULL,
    date_echeance                 DATE            NULL,
    statut                        ENUM('brouillon','valide','annule','payee','partiellement_payee')
                                    NOT NULL DEFAULT 'brouillon',
    type_reduction_globale        ENUM('aucune','montant','pourcentage') NOT NULL DEFAULT 'aucune',
    valeur_reduction_globale      DECIMAL(12,2)   NOT NULL DEFAULT 0,
    montant_brut                  DECIMAL(14,2)   NOT NULL DEFAULT 0
        COMMENT 'Somme des lignes avant réduction globale',
    montant_remise                DECIMAL(14,2)   NOT NULL DEFAULT 0
        COMMENT 'Réduction globale effectivement appliquée (calculée par l''application)',
    montant_net                   DECIMAL(14,2)   NOT NULL DEFAULT 0
        COMMENT 'Montant final dû = montant_brut - montant_remise',
    commentaire                   VARCHAR(255)    NULL,
    created_at                    TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at                    TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP
                                                    ON UPDATE CURRENT_TIMESTAMP,
    UNIQUE KEY uq_document_numero (numero),
    KEY idx_document_client (id_client),
    KEY idx_document_type_statut (type_document, statut),
    KEY idx_document_date (date_document),
    CONSTRAINT fk_document_client
        FOREIGN KEY (id_client) REFERENCES clients (id_client)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_document_origine
        FOREIGN KEY (id_document_origine) REFERENCES documents (id_document)
        ON UPDATE CASCADE ON DELETE SET NULL,
    CONSTRAINT fk_document_utilisateur
        FOREIGN KEY (id_utilisateur) REFERENCES utilisateurs (id_utilisateur)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 12. DOCUMENTS_LIGNES
-- prix_unitaire_applique est un SNAPSHOT du tarif au moment de la vente
-- (dénormalisation volontaire) : une facture ne doit jamais changer de
-- montant si le tarif de référence évolue ensuite.
-- ---------------------------------------------------------------------
CREATE TABLE documents_lignes (
    id_ligne                 BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    id_document               BIGINT UNSIGNED NOT NULL,
    id_article               INT UNSIGNED    NOT NULL,
    id_tarif                 INT UNSIGNED    NULL
        COMMENT 'Référence du tarif appliqué (traçabilité, peut être NULL pour un prix libre)',
    quantite                 DECIMAL(12,3)   NOT NULL,
    prix_unitaire_applique   DECIMAL(12,2)   NOT NULL,
    type_reduction_ligne     ENUM('aucune','montant','pourcentage') NOT NULL DEFAULT 'aucune',
    valeur_reduction_ligne   DECIMAL(12,2)   NOT NULL DEFAULT 0,
    montant_ligne            DECIMAL(14,2)   NOT NULL
        COMMENT 'Calculé par l''application = quantite * prix_unitaire_applique - réduction ligne',
    ordre_affichage          SMALLINT        NOT NULL DEFAULT 0,
    KEY idx_ligne_document (id_document),
    KEY idx_ligne_article (id_article),
    CONSTRAINT fk_ligne_document
        FOREIGN KEY (id_document) REFERENCES documents (id_document)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_ligne_article
        FOREIGN KEY (id_article) REFERENCES articles (id_article)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_ligne_tarif
        FOREIGN KEY (id_tarif) REFERENCES tarifs (id_tarif)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 13. MOUVEMENTS_STOCK
-- Journal exhaustif de toute entrée/sortie de consommable.
-- - Entrée liée à un achat  -> id_depense renseigné
-- - Sortie liée à une vente -> id_document_ligne renseigné (traçabilité
--   de la déduction : "cette photo vendue a consommé ce papier/encre")
-- - Ajustement manuel       -> les deux restent NULL
-- ---------------------------------------------------------------------
CREATE TABLE mouvements_stock (
    id_mouvement       BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    id_article         INT UNSIGNED    NOT NULL,
    type_mouvement     ENUM('entree','sortie') NOT NULL,
    motif               ENUM('achat','consommation_prestation','ajustement_inventaire','perte_casse','retour','autre')
                          NOT NULL,
    quantite            DECIMAL(12,3)   NOT NULL,
    id_document_ligne   BIGINT UNSIGNED NULL,
    id_depense          INT UNSIGNED    NULL,
    id_utilisateur      INT UNSIGNED    NULL,
    date_mouvement      DATETIME        NOT NULL DEFAULT CURRENT_TIMESTAMP,
    commentaire          VARCHAR(255)    NULL,
    KEY idx_mouvement_article_date (id_article, date_mouvement),
    KEY idx_mouvement_ligne (id_document_ligne),
    KEY idx_mouvement_depense (id_depense),
    CONSTRAINT fk_mouvement_article
        FOREIGN KEY (id_article) REFERENCES articles (id_article)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_mouvement_ligne
        FOREIGN KEY (id_document_ligne) REFERENCES documents_lignes (id_ligne)
        ON UPDATE CASCADE ON DELETE SET NULL,
    CONSTRAINT fk_mouvement_depense
        FOREIGN KEY (id_depense) REFERENCES depenses (id_depense)
        ON UPDATE CASCADE ON DELETE SET NULL,
    CONSTRAINT fk_mouvement_utilisateur
        FOREIGN KEY (id_utilisateur) REFERENCES utilisateurs (id_utilisateur)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 14. MODES_PAIEMENT
-- ---------------------------------------------------------------------
CREATE TABLE modes_paiement (
    id_mode_paiement INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    code             VARCHAR(30)     NOT NULL,
    libelle          VARCHAR(100)    NOT NULL,
    actif            TINYINT(1)      NOT NULL DEFAULT 1,
    UNIQUE KEY uq_mode_paiement_code (code)
) ENGINE=InnoDB;

-- ---------------------------------------------------------------------
-- 15. PAIEMENTS
-- Flux financiers entrants liés au règlement des factures. (Paiements multiples possibles)
-- ---------------------------------------------------------------------
CREATE TABLE paiements (
    id_paiement       BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
    id_document       BIGINT UNSIGNED NOT NULL,
    montant           DECIMAL(12,2)   NOT NULL,
    id_mode_paiement  INT UNSIGNED    NOT NULL,
    date_paiement     DATE            NOT NULL,
    id_utilisateur    INT UNSIGNED    NULL,
    commentaire       VARCHAR(255)    NULL,
    created_at        TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
    KEY idx_paiement_document (id_document),
    KEY idx_paiement_date (date_paiement),
    KEY idx_paiement_mode (id_mode_paiement),
    CONSTRAINT fk_paiement_document
        FOREIGN KEY (id_document) REFERENCES documents (id_document)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_paiement_mode
        FOREIGN KEY (id_mode_paiement) REFERENCES modes_paiement (id_mode_paiement)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_paiement_utilisateur
        FOREIGN KEY (id_utilisateur) REFERENCES utilisateurs (id_utilisateur)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB;

-- =====================================================================
-- NOTES D'IMPLÉMENTATION (logique applicative, en l'absence de trigger)
-- =====================================================================
-- 1. Création d'une facture avec une ligne "service" (ex: Photo Manasa) :
--    a) Récupérer le tarif actif dans `tarifs` (date_fin IS NULL ou
--       date_debut <= date_document <= date_fin), l'écrire en snapshot
--       dans documents_lignes.prix_unitaire_applique.
--    b) Calculer montant_ligne = quantite * prix - réduction ligne.
--    c) Pour chaque composant de `articles_composants` lié à l'article
--       vendu, insérer une ligne dans `mouvements_stock`
--       (type='sortie', motif='consommation_prestation',
--       quantite = quantite_vendue * quantite_consommee,
--       id_document_ligne = id de la ligne créée) puis décrémenter
--       `stock.quantite_actuelle` du même montant.
--
-- 2. Création d'une dépense d'achat de consommable (categories_depense
--    .necessite_article = 1) :
--    Insérer une ligne dans `mouvements_stock`
--    (type='entree', motif='achat', id_depense = id de la dépense)
--    puis incrémenter `stock.quantite_actuelle`.
--
-- 3. Transformation d'un proforma en facture :
--    Dupliquer le document (type_document='facture',
--    id_document_origine = id du proforma) et ses lignes ; c'est
--    seulement à cette étape que les mouvements de stock (point 1)
--    doivent être générés, pas au stade du proforma.
-- =====================================================================