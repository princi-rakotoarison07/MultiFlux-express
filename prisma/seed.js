const { PrismaClient } = require('@prisma/client');
const { PrismaMariaDb } = require('@prisma/adapter-mariadb');
const mariadb = require('mariadb');
const bcrypt = require('bcryptjs');
require('dotenv').config();

const pool = mariadb.createPool('mariadb://root@localhost:3306/gestion_multiservice');

const adapter = new PrismaMariaDb(pool);
const prisma = new PrismaClient({ adapter });

async function main() {
  console.log('Seeding database...');

  // 0. Roles
  console.log('Inserting Roles...');
  const roleAdmin = await prisma.role.upsert({
    where: { code: 'ADMIN' },
    update: {},
    create: { code: 'ADMIN', libelle: 'Administrateur' },
  });
  await prisma.role.upsert({
    where: { code: 'GERANT' },
    update: {},
    create: { code: 'GERANT', libelle: 'Gérant' },
  });
  await prisma.role.upsert({
    where: { code: 'CAISSIER' },
    update: {},
    create: { code: 'CAISSIER', libelle: 'Caissier' },
  });

  // 1. Utilisateur (Admin)
  console.log('Inserting Utilisateur...');
  const adminPass = await bcrypt.hash('admin', 10);
  await prisma.utilisateur.upsert({
    where: { login: 'admin@gmail.com' },
    update: { mot_de_passe_hash: adminPass, id_role: roleAdmin.id_role },
    create: {
      nom_utilisateur: 'Administrateur',
      login: 'admin@gmail.com',
      mot_de_passe_hash: adminPass,
      id_role: roleAdmin.id_role,
      actif: true,
    },
  });

  // 2. Categories Article
  console.log('Inserting Categories Article...');
  const catSaisie = await prisma.categorieArticle.upsert({
    where: { code: 'SERV_SAISIE' },
    update: {},
    create: { code: 'SERV_SAISIE', libelle: 'Saisie', type_categorie: 'service', description: 'Saisie de documents et mise en page' },
  });
  const catPlast = await prisma.categorieArticle.upsert({
    where: { code: 'SERV_PLAST' },
    update: {},
    create: { code: 'SERV_PLAST', libelle: 'Plastification', type_categorie: 'service', description: 'Plastification de documents' },
  });
  const catImpr = await prisma.categorieArticle.upsert({
    where: { code: 'SERV_IMPR' },
    update: {},
    create: { code: 'SERV_IMPR', libelle: 'Impression', type_categorie: 'service', description: 'Impression de documents N&B ou Couleur' },
  });
  const catPhoto = await prisma.categorieArticle.upsert({
    where: { code: 'SERV_PHOTO' },
    update: {},
    create: { code: 'SERV_PHOTO', libelle: 'Photo', type_categorie: 'service', description: 'Prise de vue et tirage' },
  });
  const catCopie = await prisma.categorieArticle.upsert({
    where: { code: 'SERV_COPIE' },
    update: {},
    create: { code: 'SERV_COPIE', libelle: 'Photocopie', type_categorie: 'service' },
  });
  const catPapier = await prisma.categorieArticle.upsert({
    where: { code: 'CONS_PAPIER' },
    update: {},
    create: { code: 'CONS_PAPIER', libelle: 'Papier', type_categorie: 'produit', description: 'Rames et feuilles de papier' },
  });
  const catEncre = await prisma.categorieArticle.upsert({
    where: { code: 'CONS_ENCRE' },
    update: {},
    create: { code: 'CONS_ENCRE', libelle: 'Encre', type_categorie: 'produit', description: 'Encre pour imprimantes' },
  });

  // 3. Articles (Consommables)
  console.log('Inserting Consommables...');
  const artPapierA4 = await prisma.article.upsert({
    where: { code: 'PAP_A4' },
    update: {},
    create: { id_categorie: catPapier.id_categorie, code: 'PAP_A4', nom: 'Papier A4 80g', type_article: 'consommable', unite_mesure: 'feuille', gere_stock: true },
  });
  const artPapierA6 = await prisma.article.upsert({
    where: { code: 'PAP_A6' },
    update: {},
    create: { id_categorie: catPapier.id_categorie, code: 'PAP_A6', nom: 'Papier Photo A6', type_article: 'consommable', unite_mesure: 'feuille', gere_stock: true },
  });
  const artEncreNoire = await prisma.article.upsert({
    where: { code: 'ENC_NOIRE' },
    update: {},
    create: { id_categorie: catEncre.id_categorie, code: 'ENC_NOIRE', nom: 'Encre Noire', type_article: 'consommable', unite_mesure: 'ml', gere_stock: true },
  });
  const artEncreCoul = await prisma.article.upsert({
    where: { code: 'ENC_COUL' },
    update: {},
    create: { id_categorie: catEncre.id_categorie, code: 'ENC_COUL', nom: 'Encre Couleur', type_article: 'consommable', unite_mesure: 'ml', gere_stock: true },
  });

  // 3. Articles (Services)
  console.log('Inserting Services...');
  const artPhoGen = await prisma.article.upsert({
    where: { code: 'PHO_GEN' },
    update: {},
    create: { id_categorie: catPhoto.id_categorie, code: 'PHO_GEN', nom: 'Service Photo', type_article: 'service' },
  });
  
  const artImpNB = await prisma.article.upsert({
    where: { code: 'IMP_NB' },
    update: {},
    create: { id_categorie: catImpr.id_categorie, code: 'IMP_NB', nom: 'Impression N&B', type_article: 'service' },
  });

  // 4. Articles Composants (Nomenclature)
  console.log('Inserting Nomenclatures...');
  await prisma.articleComposant.upsert({
    where: { id_article_service_id_article_consommable: { id_article_service: artImpNB.id_article, id_article_consommable: artPapierA4.id_article } },
    update: {},
    create: { id_article_service: artImpNB.id_article, id_article_consommable: artPapierA4.id_article, quantite_consommee: 1.0 },
  });
  await prisma.articleComposant.upsert({
    where: { id_article_service_id_article_consommable: { id_article_service: artImpNB.id_article, id_article_consommable: artEncreNoire.id_article } },
    update: {},
    create: { id_article_service: artImpNB.id_article, id_article_consommable: artEncreNoire.id_article, quantite_consommee: 0.05 },
  });

  // 5. Stock Initial
  console.log('Inserting Stock Initial...');
  await prisma.stock.upsert({
    where: { id_article: artPapierA4.id_article },
    update: {},
    create: { id_article: artPapierA4.id_article, quantite_actuelle: 5000, seuil_alerte: 500 },
  });
  await prisma.stock.upsert({
    where: { id_article: artEncreNoire.id_article },
    update: {},
    create: { id_article: artEncreNoire.id_article, quantite_actuelle: 500, seuil_alerte: 50 },
  });

  // 6. Clients
  console.log('Inserting Clients...');
  await prisma.client.upsert({
    where: { code: 'CLI_PASS' },
    update: {},
    create: { code: 'CLI_PASS', nom: 'Client Passager', telephone: '0340000000' },
  });

  // 7. Modes de paiement
  console.log('Inserting Modes Paiement...');
  await prisma.modePaiement.upsert({
    where: { code: 'ESPECES' },
    update: {},
    create: { code: 'ESPECES', libelle: 'Espèces' },
  });
  await prisma.modePaiement.upsert({
    where: { code: 'MOBILE_MONEY' },
    update: {},
    create: { code: 'MOBILE_MONEY', libelle: 'Mobile Money' },
  });

  console.log('Seeding completed!');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
    await pool.end();
  });
