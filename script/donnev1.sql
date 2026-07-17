USE gestion_multiservice;

-- =====================================================================
-- 0. ROLES
-- =====================================================================
INSERT INTO roles (code, libelle) VALUES
('ADMIN', 'Administrateur'),
('GERANT', 'Gérant'),
('CAISSIER', 'Caissier');

-- =====================================================================
-- 1. UTILISATEURS
-- =====================================================================
-- Insertion de l'administrateur
-- Mdp: admin (le mot de passe devra être hashé par l'application, 
-- ici nous mettons un hash bcrypt factice ou brut à remplacer selon votre lib)
INSERT INTO utilisateurs (nom_utilisateur, login, mot_de_passe_hash, id_role, actif) VALUES
('Administrateur', 'admin@gmail.com', '$2b$10$CGoXuqNynqbOzleY1FuACeMgpl7DiTnTdjDYEVGv5vdr4MOJ0gFVG', (SELECT id_role FROM roles WHERE code='ADMIN'), 1);

-- =====================================================================
-- 2. CATEGORIES_ARTICLE
-- =====================================================================
INSERT INTO categories_article (code, libelle, type_categorie, description) VALUES
('SERV_SAISIE', 'Saisie', 'service', 'Saisie de documents et mise en page'),
('SERV_PLAST', 'Plastification', 'service', 'Plastification de documents (différents formats)'),
('SERV_IMPR', 'Impression', 'service', 'Impression de documents N&B ou Couleur'),
('SERV_PHOTO', 'Photo', 'service', 'Prise de vue et tirage (Manasa, Maka-pic, etc.)'),
('SERV_SCAN', 'Scan', 'service', 'Numérisation en PDF ou image'),
('SERV_REP', 'Réparation PC', 'service', 'Diagnostic et dépannage matériel/logiciel'),
('SERV_COPIE', 'Photocopie', 'service', 'Copie de documents multiples formats'),
('CONS_PAPIER', 'Papier', 'produit', 'Rames et feuilles de papier pour impression'),
('CONS_ENCRE', 'Encre', 'produit', 'Encre pour imprimantes et photocopieurs');

-- =====================================================================
-- 3. ARTICLES
-- =====================================================================
-- A) Consommables (doivent être insérés en premier pour les lier plus tard si besoin)
INSERT INTO articles (id_categorie, code, nom, type_article, unite_mesure, gere_stock) VALUES
((SELECT id_categorie FROM categories_article WHERE code='CONS_PAPIER'), 'PAP_A4', 'Papier A4 80g', 'consommable', 'feuille', 1),
((SELECT id_categorie FROM categories_article WHERE code='CONS_PAPIER'), 'PAP_A6', 'Papier Photo A6', 'consommable', 'feuille', 1),
((SELECT id_categorie FROM categories_article WHERE code='CONS_ENCRE'), 'ENC_NOIRE', 'Encre Noire', 'consommable', 'ml', 1),
((SELECT id_categorie FROM categories_article WHERE code='CONS_ENCRE'), 'ENC_COUL', 'Encre Couleur', 'consommable', 'ml', 1);

-- B) Services - Prestations
-- Parent générique pour la Photo
INSERT INTO articles (id_categorie, code, nom, type_article, gere_stock) VALUES
((SELECT id_categorie FROM categories_article WHERE code='SERV_PHOTO'), 'PHO_GEN', 'Service Photo', 'service', 0);

-- Sous-types (en utilisant le parent ci-dessus)
INSERT INTO articles (id_categorie, id_article_parent, code, nom, type_article, gere_stock) VALUES
((SELECT id_categorie FROM categories_article WHERE code='SERV_PHOTO'), (SELECT id_a FROM (SELECT id_article AS id_a FROM articles WHERE code='PHO_GEN') t), 'PHO_MANASA', 'Photo Manasa', 'service', 0),
((SELECT id_categorie FROM categories_article WHERE code='SERV_PHOTO'), (SELECT id_a FROM (SELECT id_article AS id_a FROM articles WHERE code='PHO_GEN') t), 'PHO_MAKA', 'Photo Maka-pic', 'service', 0);

-- Autres Services
INSERT INTO articles (id_categorie, code, nom, type_article, gere_stock) VALUES
((SELECT id_categorie FROM categories_article WHERE code='SERV_SAISIE'), 'SAI_A4', 'Saisie A4', 'service', 0),
((SELECT id_categorie FROM categories_article WHERE code='SERV_PLAST'), 'PLAST_A4', 'Plastification A4', 'service', 0),
((SELECT id_categorie FROM categories_article WHERE code='SERV_IMPR'), 'IMP_NB', 'Impression N&B', 'service', 0),
((SELECT id_categorie FROM categories_article WHERE code='SERV_IMPR'), 'IMP_COUL', 'Impression Couleur', 'service', 0),
((SELECT id_categorie FROM categories_article WHERE code='SERV_SCAN'), 'SCAN_PDF', 'Scan PDF', 'service', 0),
((SELECT id_categorie FROM categories_article WHERE code='SERV_REP'), 'REP_PC', 'Réparation PC', 'service', 0),
((SELECT id_categorie FROM categories_article WHERE code='SERV_COPIE'), 'COP_NB', 'Photocopie N&B', 'service', 0),
((SELECT id_categorie FROM categories_article WHERE code='SERV_COPIE'), 'COP_COUL', 'Photocopie Couleur', 'service', 0);


-- =====================================================================
-- 4. ARTICLES_COMPOSANTS (Nomenclature)
-- =====================================================================
-- Impression N&B consomme 1 feuille A4 et 0.05 ml d'encre noire
INSERT INTO articles_composants (id_article_service, id_article_consommable, quantite_consommee) VALUES
((SELECT id_article FROM articles WHERE code='IMP_NB'), (SELECT id_article FROM articles WHERE code='PAP_A4'), 1.000),
((SELECT id_article FROM articles WHERE code='IMP_NB'), (SELECT id_article FROM articles WHERE code='ENC_NOIRE'), 0.050);

-- Impression Couleur consomme 1 feuille A4, 0.05 ml noire et 0.1 ml couleur
INSERT INTO articles_composants (id_article_service, id_article_consommable, quantite_consommee) VALUES
((SELECT id_article FROM articles WHERE code='IMP_COUL'), (SELECT id_article FROM articles WHERE code='PAP_A4'), 1.000),
((SELECT id_article FROM articles WHERE code='IMP_COUL'), (SELECT id_article FROM articles WHERE code='ENC_NOIRE'), 0.050),
((SELECT id_article FROM articles WHERE code='IMP_COUL'), (SELECT id_article FROM articles WHERE code='ENC_COUL'), 0.100);

-- Photo Manasa consomme 1 feuille A6 photo et 0.5 ml encre couleur
INSERT INTO articles_composants (id_article_service, id_article_consommable, quantite_consommee) VALUES
((SELECT id_article FROM articles WHERE code='PHO_MANASA'), (SELECT id_article FROM articles WHERE code='PAP_A6'), 1.000),
((SELECT id_article FROM articles WHERE code='PHO_MANASA'), (SELECT id_article FROM articles WHERE code='ENC_COUL'), 0.500);

-- Photo Maka-pic consomme 1 feuille A6 photo et 0.5 ml encre couleur
INSERT INTO articles_composants (id_article_service, id_article_consommable, quantite_consommee) VALUES
((SELECT id_article FROM articles WHERE code='PHO_MAKA'), (SELECT id_article FROM articles WHERE code='PAP_A6'), 1.000),
((SELECT id_article FROM articles WHERE code='PHO_MAKA'), (SELECT id_article FROM articles WHERE code='ENC_COUL'), 0.500);

-- Photocopie N&B consomme 1 feuille A4 et 0.05 ml encre noire
INSERT INTO articles_composants (id_article_service, id_article_consommable, quantite_consommee) VALUES
((SELECT id_article FROM articles WHERE code='COP_NB'), (SELECT id_article FROM articles WHERE code='PAP_A4'), 1.000),
((SELECT id_article FROM articles WHERE code='COP_NB'), (SELECT id_article FROM articles WHERE code='ENC_NOIRE'), 0.050);


-- =====================================================================
-- 5. TARIFS (Prix unitaire actuel par prestation)
-- =====================================================================
INSERT INTO tarifs (id_article, prix_unitaire, date_debut) VALUES
((SELECT id_article FROM articles WHERE code='SAI_A4'), 800.00, '2024-01-01'),
((SELECT id_article FROM articles WHERE code='PLAST_A4'), 1000.00, '2024-01-01'),
((SELECT id_article FROM articles WHERE code='IMP_NB'), 200.00, '2024-01-01'),
((SELECT id_article FROM articles WHERE code='IMP_COUL'), 500.00, '2024-01-01'),
((SELECT id_article FROM articles WHERE code='PHO_MANASA'), 1500.00, '2024-01-01'),
((SELECT id_article FROM articles WHERE code='PHO_MAKA'), 2500.00, '2024-01-01'),
((SELECT id_article FROM articles WHERE code='SCAN_PDF'), 500.00, '2024-01-01'),
((SELECT id_article FROM articles WHERE code='REP_PC'), 15000.00, '2024-01-01'),
((SELECT id_article FROM articles WHERE code='COP_NB'), 100.00, '2024-01-01'),
((SELECT id_article FROM articles WHERE code='COP_COUL'), 300.00, '2024-01-01');


-- =====================================================================
-- 6. STOCK INITIAL (Niveaux de base)
-- =====================================================================
INSERT INTO stock (id_article, quantite_actuelle, seuil_alerte) VALUES
((SELECT id_article FROM articles WHERE code='PAP_A4'), 5000.000, 500.000),  -- 5000 feuilles = 10 rames de 500
((SELECT id_article FROM articles WHERE code='PAP_A6'), 1000.000, 100.000), 
((SELECT id_article FROM articles WHERE code='ENC_NOIRE'), 500.000, 50.000),  -- 500 ml
((SELECT id_article FROM articles WHERE code='ENC_COUL'), 500.000, 50.000);   -- 500 ml


-- =====================================================================
-- 7. CATEGORIES_DEPENSE
-- =====================================================================
INSERT INTO categories_depense (code, libelle, necessite_article) VALUES
('ACH_PAPIER', 'Achat de Papier', 1),
('ACH_ENCRE', 'Achat d''Encre', 1),
('ENTRETIEN', 'Frais d''entretien externe', 0),
('DEP_DIV', 'Dépenses diverses', 0),
('DEP_FAM', 'Dépenses familiales', 0);


-- =====================================================================
-- 8. CLIENTS (Base de test)
-- =====================================================================
INSERT INTO clients (code, nom, telephone) VALUES
('CLI_PASS', 'Client Passager', '0340000000'),
('CLI_PRO', 'Entreprise ABC', '0321111111');

-- =====================================================================
-- 9. MODES_PAIEMENT
-- =====================================================================
INSERT INTO modes_paiement (code, libelle) VALUES
('ESPECES', 'Espèces'),
('MOBILE_MONEY', 'Mobile Money (MVola, Orange, Airtel)'),
('AUTRE', 'Autre');
