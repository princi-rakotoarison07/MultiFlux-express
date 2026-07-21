# 🗺️ Feuille de route technique — Application de Gestion Multiservice

> Cahier des charges technique / Todo List de développement
> Backend : **Node.js + Express** · Frontend : **HTML / CSS / JS (vanilla ou léger)**
> Base de données : **MySQL** (schéma `scriptv1.sql` + jeu de données `donnev1.sql`)
> ⚠️ Le schéma ne contient **aucun trigger** : toute la logique métier (calcul des montants,
> snapshot des tarifs, déduction de stock, transformation proforma → facture) doit être
> implémentée **côté backend**, dans des **transactions SQL explicites** (`START TRANSACTION` /
> `COMMIT` / `ROLLBACK`). C'est le point d'attention n°1 de tout le projet.

---

## Légende

- `- [ ]` tâche à faire
- 🔧 = point technique complexe (à lire attentivement)
- 🎨 = recommandation UI/UX
- 🔐 = point lié à la sécurité / aux droits d'accès

---

## Sommaire des phases

| Phase | Objectif |
|---|---|
| 0 | Socle technique (init backend/frontend, connexion DB) |
| 1 | Authentification & utilisateurs |
| 2 | Module Configuration (paramétrage transverse et modulable) |
| 3 | Catalogue Articles, Nomenclature & Tarifs |
| 4 | CRM Clients |
| 5 | Stock & Mouvements |
| 6 | Documents commerciaux (Proforma / Facture) & Paiements |
| 7 | Dépenses |
| 8 | Dashboard & Reporting |
| 9 | UI/UX transverse, exports, tests, déploiement |

---

## PHASE 0 — Structure de base & initialisation

### 0.1 Backend (Node.js / Express)
- [ ] Initialiser le projet (`npm init`, structure `src/{config,routes,controllers,services,models,middlewares,utils}`)
- [ ] Installer les dépendances : `express`, `mysql2`, `dotenv`, `jsonwebtoken`, `bcrypt`, `express-validator`, `cors`, `morgan`, `helmet`
- [ ] Configurer le pool de connexions MySQL avec `mysql2/promise` (🔧 utiliser un **pool**, pas une connexion unique, pour supporter les transactions concurrentes)
- [ ] Mettre en place une architecture en couches : `routes → controllers → services (logique métier) → models (accès SQL)`
- [ ] Créer un middleware global de gestion d'erreurs (`errorHandler`) renvoyant un format JSON standard `{ success, message, data, errors }`
- [ ] Créer un middleware de logs (`morgan`) et un fichier `.env` (`DB_HOST`, `DB_USER`, `DB_PASS`, `DB_NAME`, `JWT_SECRET`)
- [ ] Importer `scriptv1.sql` puis `donnev1.sql` dans un script `npm run db:init` (via `mysql2` ou CLI `mysql`)

### 0.2 Frontend (HTML/JS/CSS)
- [ ] Définir l'arborescence : `public/{css,js,pages,components,assets}`
- [ ] Mettre en place un **layout commun** : sidebar de navigation + topbar + zone de contenu (🎨 layout type "back-office", responsive dès le départ — flexbox/CSS grid, breakpoint mobile avec sidebar en drawer)
- [ ] Créer un module JS central `api.js` : wrapper `fetch()` avec gestion du token JWT (header `Authorization: Bearer`), gestion centralisée des erreurs HTTP
- [ ] Créer un système de **notifications toast** réutilisable (succès / erreur / info / warning) 🎨
- [ ] Créer un composant **modal générique** réutilisable (ouverture/fermeture, formulaire dynamique injecté) 🎨
- [ ] Créer un composant **DataTable générique** (recherche, tri par colonne, pagination, colonnes configurables) 🎨 — base de toutes les listes de l'application
- [ ] Créer un composant de **confirmation d'action** (ex: suppression) avant tout appel destructeur

### 0.3 Base de données
- [ ] Vérifier l'exécution complète de `scriptv1.sql` (contraintes `CHECK`, FK) sur MySQL 8.0.16+
- [ ] Charger les données de référence `donnev1.sql` (rôles, catégories, articles, nomenclature, tarifs, stock initial)
- [ ] Documenter dans un fichier `DB_NOTES.md` les 3 règles applicatives critiques déjà commentées en fin de `scriptv1.sql` (snapshot tarif, déduction stock, transformation proforma→facture)

---

## PHASE 1 — Authentification & Utilisateurs 🔐

### Pages
- [ ] Page `Connexion` (login + mot de passe)
- [ ] Page `Mon profil` (changer son mot de passe)
- [ ] Page `Configuration > Utilisateurs` (liste + CRUD)
- [ ] Page `Configuration > Rôles` (liste + CRUD sur la table `roles`)

### Backend
- [ ] `POST /api/auth/login` : vérifier `login` + `mot_de_passe_hash` (bcrypt.compare), générer un JWT contenant `id_utilisateur`, `id_role`
- [ ] Middleware `authMiddleware` : vérifie le JWT sur toutes les routes protégées
- [ ] Middleware `roleMiddleware(rolesAutorises)` : contrôle d'accès par rôle (ADMIN / GERANT / CAISSIER) 🔐
- [ ] `CRUD /api/utilisateurs` (création avec hash bcrypt du mot de passe, désactivation logique via `actif=0` plutôt que suppression physique)
- [ ] `CRUD /api/roles`

### Logique métier
- [ ] Restreindre les pages **Dépenses**, **Configuration**, **Rapports financiers** aux rôles ADMIN/GERANT (le CAISSIER se limite à la vente et à la consultation stock)
- [ ] Journaliser `id_utilisateur` sur toute création (document, dépense, mouvement de stock) — déjà prévu dans le schéma, il faut le **propager systématiquement** depuis le token JWT

### UI/UX 🎨
- [ ] Formulaire de connexion épuré, message d'erreur clair (identifiants invalides / compte désactivé)
- [ ] Masquer/afficher les menus de la sidebar selon le rôle connu côté frontend (en plus du contrôle backend, qui reste la seule source de vérité)
- [ ] Toast de confirmation à la connexion/déconnexion

---

## PHASE 2 — Module Configuration (paramétrage transverse) 🔧

> Principe directeur : **aucune valeur métier ne doit être codée en dur**. Toute liste
> utilisée dans un `<select>` ailleurs dans l'app (catégories, modes de paiement, catégories
> de dépense) doit provenir d'une table paramétrable via une page CRUD dédiée, accessible
> uniquement aux rôles ADMIN/GERANT.

### 2.1 Catégories d'articles (`categories_article`)
- [ ] Page `Configuration > Catégories d'articles` : DataTable (code, libellé, type_categorie, actif)
- [ ] Modale ajout/édition : champs `code`, `libelle`, `type_categorie` (select service/produit), `description`, `actif` (switch) 🎨
- [ ] `CRUD /api/categories-articles`
- [ ] Empêcher la désactivation d'une catégorie encore utilisée par des articles actifs (contrôle métier + message toast explicite)

### 2.2 Catégories de dépenses (`categories_depense`)
- [ ] Page `Configuration > Catégories de dépenses` : DataTable + modale
- [ ] Champ clé `necessite_article` (switch) : **doit dynamiquement afficher/masquer** le champ "Article lié" dans le formulaire de saisie de dépense (Phase 7) — c'est l'exemple concret de "fonctionnalité activable sans toucher au code" 🔧🎨
- [ ] `CRUD /api/categories-depenses`

### 2.3 Modes de paiement (`modes_paiement`)
- [ ] Page `Configuration > Modes de paiement` : DataTable + modale (code, libellé, actif)
- [ ] `CRUD /api/modes-paiement`
- [ ] Alimente dynamiquement le `<select>` du formulaire de paiement (Phase 6.4)

### 2.4 Principe des pages de configuration modulables 🎨🔧
- [ ] Concevoir un **composant de formulaire générique piloté par une définition JSON** (`{champ, type, requis, options}`) réutilisé par toutes les pages Configuration → ajouter un champ de configuration = modifier le JSON, pas le code HTML
- [ ] Ajouter un flag `actif` visible sous forme de **switch** sur toutes les entités paramétrables, avec filtre "Afficher les inactifs" dans chaque DataTable
- [ ] Prévoir un menu latéral dédié **"⚙️ Configuration"** regroupant Rôles, Utilisateurs, Catégories d'articles, Catégories de dépenses, Modes de paiement

---

## PHASE 3 — Catalogue : Articles, Nomenclature & Tarifs

### 3.1 Articles (services et consommables) — table unique `articles`
- [ ] Page `Catalogue > Articles` : DataTable avec filtres (type_article : service/consommable/produit_divers, catégorie, actif)
- [ ] Modale d'ajout/édition avec champs conditionnels 🎨 :
  - si `type_article = service` → pas de champ stock
  - si `type_article = consommable` → afficher `unite_mesure`, `gere_stock`, et lien vers le stock initial
- [ ] Gestion du **sous-type** via `id_article_parent` (🔧 ex : `PHO_MANASA` a pour parent `PHO_GEN`) : sélecteur "Article parent" filtré sur les articles de type service sans parent (évite les hiérarchies à plus de 2 niveaux, à valider en règle de gestion)
- [ ] `CRUD /api/articles` avec jointure vers `categories_article` pour affichage du libellé de catégorie (🔧 `LEFT JOIN categories_article ON articles.id_categorie = categories_article.id_categorie`)
- [ ] Contrôle : impossible de désactiver un article référencé dans une nomenclature active ou un document non soldé

### 3.2 Nomenclature / BOM (`articles_composants`)
- [ ] Page `Catalogue > Nomenclatures` : accessible depuis la fiche d'un article `service` ("Composition")
- [ ] Interface **type tableau éditable en ligne** 🎨 : ajout dynamique de lignes (article consommable + quantité consommée), suppression en un clic, sans rechargement de page (AJAX)
- [ ] `GET /api/articles/:id/composants` (🔧 jointure `articles_composants JOIN articles ON id_article_consommable` pour afficher le nom et l'unité du consommable)
- [ ] `POST/PUT/DELETE /api/composants`
- [ ] Validation : un article ne peut pas se composer lui-même (contrôle applicatif, `id_article_service ≠ id_article_consommable`)

### 3.3 Tarifs (historique des prix)
- [ ] Page `Catalogue > Tarifs` accessible depuis la fiche article : liste chronologique des tarifs (date_debut, date_fin, prix_unitaire)
- [ ] Formulaire "Nouveau tarif" : saisie `prix_unitaire` + `date_debut` uniquement
- [ ] 🔧 **Logique métier critique** côté service backend `tarifService.creerNouveauTarif()` :
  1. Récupérer le tarif actif courant (`date_fin IS NULL`) de l'article
  2. Le clôturer (`UPDATE tarifs SET date_fin = date_debut_nouveau - 1 JOUR`)
  3. Insérer le nouveau tarif avec `date_fin = NULL`
  4. Exécuter les deux opérations dans **une transaction** (rollback si l'une échoue)
- [ ] `GET /api/articles/:id/tarif-actif` : retourne le tarif dont `date_fin IS NULL` (ou `date_debut <= NOW() <= date_fin`) — utilisé par le module Documents pour le snapshot de prix
- [ ] 🎨 Afficher le prix actuel en évidence (badge) en tête de la fiche article, et l'historique sous forme de frise chronologique ou timeline simple

---

## PHASE 4 — CRM Clients

- [ ] Page `Clients` : DataTable (code, nom, téléphone, email, actif) avec recherche instantanée
- [ ] Modale ajout/édition client (`code`, `nom`, `telephone`, `email`, `adresse`)
- [ ] `CRUD /api/clients`
- [ ] Fiche client détaillée : onglets **Documents** (historique proformas/factures) / **Paiements** / **Solde dû** 🎨
- [ ] 🔧 `GET /api/clients/:id/solde` : `SUM(documents.montant_net) - SUM(paiements.montant)` pour les factures non annulées du client (jointure `documents LEFT JOIN paiements`)
- [ ] Client générique "Client Passager" à protéger contre la suppression (utilisé pour les ventes au comptant sans identification)

---

## PHASE 5 — Stock & Mouvements

### Pages
- [ ] Page `Stock > Niveaux de stock` : DataTable des articles `gere_stock=1` avec `quantite_actuelle`, `seuil_alerte`, alerte visuelle (badge rouge/orange) si `quantite_actuelle <= seuil_alerte` 🎨
- [ ] Page `Stock > Mouvements` : journal en lecture seule, filtrable par article / type (entrée/sortie) / motif / période
- [ ] Formulaire "Ajustement manuel de stock" (motif `ajustement_inventaire` ou `perte_casse`) réservé ADMIN/GERANT 🔐

### Backend
- [ ] `GET /api/stock` (jointure `stock JOIN articles`)
- [ ] `GET /api/mouvements-stock` avec filtres et pagination serveur (🔧 volumétrie potentiellement élevée → **pagination obligatoire côté SQL**, `LIMIT/OFFSET` ou pagination par curseur)
- [ ] `POST /api/stock/ajustement` : dans une transaction, insérer la ligne `mouvements_stock` (motif adéquat) puis `UPDATE stock SET quantite_actuelle = quantite_actuelle ± quantite`
- [ ] Fonction utilitaire partagée `stockService.enregistrerMouvement(connexion, {id_article, type_mouvement, motif, quantite, id_document_ligne|id_depense, id_utilisateur})` réutilisée par les modules Documents (sortie) et Dépenses (entrée) — **ne jamais dupliquer cette logique**

### UI/UX 🎨
- [ ] Widget "Alertes stock" sur le dashboard (Phase 8), cliquable vers la liste filtrée
- [ ] Graphique simple d'évolution du stock d'un article sur 30 jours (page de détail article)

---

## PHASE 6 — Documents commerciaux (Proforma / Facture) & Paiements

> Module central de l'application — à traiter avec le plus grand soin sur les transactions.

### 6.1 Pages
- [ ] Page `Documents > Proformas` (DataTable filtrable par statut/client/date)
- [ ] Page `Documents > Factures` (idem + filtre solde dû/soldée)
- [ ] Page `Nouveau document` (formulaire unique réutilisé pour proforma ET facture, cohérent avec la table unifiée `documents`)
- [ ] Page `Détail document` : en-tête (client, dates, statut) + tableau des lignes + bloc réductions + bloc paiements (si facture)

### 6.2 Création d'un document (proforma ou facture)
- [ ] Sélecteur client (avec option "création rapide" en modale si client non trouvé) 🎨
- [ ] Ajout de lignes via un **sélecteur d'article avec recherche** (autocomplete) ; à la sélection :
  - 🔧 appel `GET /api/articles/:id/tarif-actif` → pré-remplissage automatique de `prix_unitaire_applique` (modifiable si besoin, ex : prix libre négocié)
  - saisie de la `quantite`
  - calcul JS **temps réel** du `montant_ligne` = `quantite × prix − réduction ligne` sans appel serveur (recalcul à chaque `input`) 🎨
- [ ] Réduction par ligne : toggle `aucune / montant / pourcentage` + champ valeur, avec validation front (pourcentage entre 0 et 100)
- [ ] Réduction globale du document : même principe (`type_reduction_globale`, `valeur_reduction_globale`), appliquée sur le total après réductions de lignes
- [ ] Récapitulatif live (🎨 zone fixe en bas ou en sidebar du formulaire) : Montant brut / Remise lignes / Montant après remise lignes / Remise globale / **Montant net à payer**
- [ ] `POST /api/documents` : 🔧 **transaction complète** :
  1. `INSERT INTO documents (...)` avec `montant_brut`, `montant_remise`, `montant_net` recalculés **côté serveur** (ne jamais faire confiance au calcul frontend seul — recalcul de contrôle obligatoire)
  2. `INSERT INTO documents_lignes` pour chaque ligne (avec `id_tarif` pour traçabilité)
  3. Commit uniquement si toutes les insertions réussissent

### 6.3 Transformation Proforma → Facture 🔧
- [ ] Bouton "Convertir en facture" visible uniquement sur les proformas au statut `brouillon`/`valide`
- [ ] `POST /api/documents/:id/convertir` : dans une transaction :
  1. Vérifier que le document source est bien un `proforma`
  2. Dupliquer l'en-tête (`type_document='facture'`, `id_document_origine = id_proforma`, nouveau `numero`, `statut='brouillon'`)
  3. Dupliquer toutes les lignes (`documents_lignes`) à l'identique
  4. **Ne pas** générer de mouvement de stock à cette étape (réservé à la validation, cf. 6.4)
- [ ] Afficher sur la facture un lien "Générée depuis le proforma n°X" (via `id_document_origine`)

### 6.4 Validation de la facture → déduction automatique du stock 🔧
- [ ] Bouton "Valider la facture" (statut `brouillon` → `valide`), réservé ADMIN/GERANT/CAISSIER selon règles internes
- [ ] `POST /api/documents/:id/valider` : 🔧 **transaction critique**, pour chaque ligne de la facture :
  1. `SELECT * FROM articles_composants WHERE id_article_service = ligne.id_article`
  2. Pour chaque composant : `quantite_a_deduire = ligne.quantite × composant.quantite_consommee`
  3. Vérifier que `stock.quantite_actuelle >= quantite_a_deduire` (bloquer et renvoyer une erreur explicite sinon, ex: "Stock insuffisant en Papier Photo A6")
  4. `INSERT INTO mouvements_stock (type='sortie', motif='consommation_prestation', id_document_ligne=...)`
  5. `UPDATE stock SET quantite_actuelle = quantite_actuelle - quantite_a_deduire`
  6. `UPDATE documents SET statut='valide'`
  7. **Rollback complet** si une seule étape échoue (ex : rupture de stock détectée en cours de boucle) — l'utilisateur doit voir la liste précise des articles en rupture
- [ ] 🎨 Avant validation, proposer une **prévisualisation de l'impact stock** ("Cette facture va consommer : 3 feuilles A4, 0.15ml encre noire...") pour anticiper les ruptures

### 6.5 Statuts et cycle de vie du document
- [ ] Implémenter la machine à états `brouillon → valide → payee/partiellement_payee`, avec `annule` accessible depuis `brouillon`/`valide` (jamais depuis `payee`)
- [ ] Badge coloré de statut dans toutes les listes 🎨

### 6.6 Paiements
- [ ] Bloc "Paiements" sur la fiche facture : liste des règlements + formulaire d'ajout (montant, mode de paiement, date)
- [ ] `POST /api/documents/:id/paiements` : insertion + recalcul du statut (`payee` si `SUM(paiements.montant) >= montant_net`, `partiellement_payee` sinon) 🔧
- [ ] Bloc solde dû mis à jour dynamiquement (AJAX) après chaque paiement, sans recharger la page 🎨
- [ ] Empêcher un paiement dont le montant dépasse le solde restant dû (contrôle backend)

### 6.7 Export PDF / Excel 🔧
- [ ] Choisir une librairie PDF (ex : `pdfkit` ou `puppeteer` + template HTML imprimable) — recommandé : template HTML/CSS dédié rendu en PDF via `puppeteer` pour garder la même mise en page que l'écran
- [ ] `GET /api/documents/:id/export/pdf` : génère un PDF avec en-tête société, infos client, tableau des lignes, réductions, montant net, mentions légales
- [ ] `GET /api/documents/:id/export/excel` (librairie `exceljs`) : export tabulaire pour comptabilité
- [ ] `GET /api/documents/export/excel` (liste complète filtrée) pour extraction comptable périodique
- [ ] 🎨 Bouton d'export accessible depuis la fiche document ET depuis la DataTable (export en masse de la sélection)

---

## PHASE 7 — Dépenses

### Pages
- [ ] Page `Dépenses` : DataTable filtrable par catégorie, période, avec total sur la période affichée
- [ ] Modale "Nouvelle dépense" 🔧🎨 :
  - Sélecteur `categorie_depense` → si `necessite_article = 1` (donnée récupérée dynamiquement), **afficher** les champs `article`, `quantité`, `prix_unitaire` (calcul auto du `montant` = quantité × prix) ; sinon les masquer et ne demander que le `montant`
- [ ] `POST /api/depenses` : 🔧 transaction :
  1. `INSERT INTO depenses`
  2. Si `id_article` renseigné → appel `stockService.enregistrerMouvement(type='entree', motif='achat', id_depense=...)` + mise à jour `stock.quantite_actuelle`
- [ ] `CRUD /api/depenses` (modification/suppression limitée dans le temps ou aux rôles ADMIN, avec re-calcul du stock associé si applicable)

---

## PHASE 8 — Dashboard & Reporting

- [ ] Page `Tableau de bord` (page d'accueil après connexion) avec widgets 🎨 :
  - Chiffre d'affaires du jour / du mois (factures `valide`/`payee`)
  - Nombre de proformas en attente de conversion
  - Alertes de stock bas (lien vers Phase 5)
  - Factures impayées / partiellement payées (top 5 par ancienneté)
  - Dépenses du mois par catégorie (mini graphique)
- [ ] `GET /api/dashboard/summary` : 🔧 regrouper plusieurs requêtes agrégées (`SUM`, `COUNT`, `GROUP BY`) en un seul appel API pour limiter les allers-retours frontend
- [ ] Page `Rapports` : export Excel des ventes / dépenses sur une période personnalisée, réservée ADMIN/GERANT

---

## PHASE 9 — UI/UX transverse, tests, déploiement

### UI/UX
- [ ] Sidebar de navigation avec sections repliables (Ventes, Stock, Dépenses, Clients, Configuration) et indicateur de page active 🎨
- [ ] Charte graphique cohérente : palette de couleurs, typographie, boutons d'action primaire/secondaire/danger normalisés
- [ ] Responsive : sidebar en drawer sur mobile, DataTables en cartes empilées sous un breakpoint donné
- [ ] Loader/skeleton pendant les appels AJAX, désactivation des boutons pendant soumission (éviter les doubles clics, en particulier sur "Valider la facture")
- [ ] Toasts systématiques après chaque action CRUD (succès/erreur), messages d'erreur explicites remontés du backend (`errors[]`)

### Tests
- [ ] Tests unitaires des services critiques (`tarifService`, `stockService`, calcul des réductions) avec Jest
- [ ] Tests d'intégration des endpoints de transaction (création facture, conversion proforma, validation avec rupture de stock simulée)
- [ ] Jeu de données de test dédié (ne pas polluer `donnev1.sql`)

### Déploiement
- [ ] Variables d'environnement séparées dev/prod (`.env.production`)
- [ ] Script de migration/rollback de schéma versionné (ex : outil `db-migrate` ou `knex migrations`) pour toute évolution future du schéma
- [ ] Sauvegarde automatisée de la base (`mysqldump` planifié)
- [ ] Mise en place de HTTPS + `helmet` + limitation de débit (`express-rate-limit`) sur `/api/auth/login` 🔐

---

## Annexe — Points de vigilance transactionnels (rappel)

| Opération | Tables impactées | Risque si non transactionnel |
|---|---|---|
| Nouveau tarif | `tarifs` (clôture + insertion) | Deux tarifs actifs simultanés pour le même article |
| Création document | `documents` + `documents_lignes` | Document sans lignes ou montants incohérents |
| Conversion proforma → facture | `documents` + `documents_lignes` | Facture partielle sans toutes ses lignes |
| Validation facture | `documents` + `mouvements_stock` + `stock` | Facture validée sans déduction de stock, ou stock négatif |
| Nouvelle dépense (achat) | `depenses` + `mouvements_stock` + `stock` | Dépense enregistrée sans entrée de stock correspondante |
| Nouveau paiement | `paiements` + `documents.statut` | Statut de facture désynchronisé du solde réel |

**Règle d'or : toute opération touchant plus d'une table métier doit être encapsulée dans une transaction MySQL explicite (`connection.beginTransaction()` / `commit()` / `rollback()` avec `mysql2/promise`).**
