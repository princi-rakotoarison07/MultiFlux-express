const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();

const serialize = (data) => JSON.parse(JSON.stringify(data, (key, value) =>
    typeof value === 'bigint' ? value.toString() : value
));

exports.getIndex = async (req, res) => {
    try {
        const now = new Date();
        const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

        // 1. CA du jour (Factures valides/payées de la journée)
        const caJourResult = await prisma.document.aggregate({
            where: {
                type_document: 'facture',
                statut: { in: ['valide', 'partiellement_payee', 'payee'] },
                date_document: { gte: startOfDay }
            },
            _sum: { montant_net: true }
        });
        const caJour = parseFloat(caJourResult._sum.montant_net || 0);

        // 2. CA du mois
        const caMoisResult = await prisma.document.aggregate({
            where: {
                type_document: 'facture',
                statut: { in: ['valide', 'partiellement_payee', 'payee'] },
                date_document: { gte: startOfMonth }
            },
            _sum: { montant_net: true }
        });
        const caMois = parseFloat(caMoisResult._sum.montant_net || 0);

        // 3. Proformas en attente
        const proformas = await prisma.document.count({
            where: {
                type_document: 'proforma',
                statut: { in: ['brouillon', 'valide'] }
            }
        });

        // 4. Nombre total de clients actifs
        const totalClients = await prisma.client.count({ where: { actif: true } });

        // 5. Alertes de stock bas (comparaison JS-side pour compatibilité Prisma)
        const allStock = await prisma.stock.findMany({
            where: { article: { gere_stock: true, actif: true } },
            include: { article: true }
        });
        const alertesStock = allStock
            .filter(s => parseFloat(s.seuil_alerte) > 0 && parseFloat(s.quantite_actuelle) <= parseFloat(s.seuil_alerte))
            .slice(0, 10);

        // 6. Factures impayées (Top 5 par ancienneté)
        const facturesImpayees = await prisma.document.findMany({
            where: {
                type_document: 'facture',
                statut: { in: ['valide', 'partiellement_payee'] }
            },
            include: { client: true, paiements: true },
            orderBy: { date_document: 'asc' },
            take: 5
        });

        const impayeesWithSolde = facturesImpayees.map(f => {
            const totalPaye = f.paiements.reduce((s, p) => s + parseFloat(p.montant), 0);
            return {
                ...f,
                soldeDu: parseFloat(f.montant_net) - totalPaye
            };
        });

        // 7. Dépenses du mois par catégorie (graphique doughnut)
        const depenses = await prisma.depense.findMany({
            where: { date_depense: { gte: startOfMonth } },
            include: { categorie: true }
        });

        const depensesParCategorie = {};
        let totalDepensesMois = 0;
        depenses.forEach(d => {
            const catName = d.categorie.libelle;
            const montant = parseFloat(d.montant);
            totalDepensesMois += montant;
            if (!depensesParCategorie[catName]) depensesParCategorie[catName] = 0;
            depensesParCategorie[catName] += montant;
        });

        // 8. CA des 7 derniers jours (graphique barres)
        const ca7jours = [];
        for (let i = 6; i >= 0; i--) {
            const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
            const dayEnd = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i + 1);
            
            const dayResult = await prisma.document.aggregate({
                where: {
                    type_document: 'facture',
                    statut: { in: ['valide', 'partiellement_payee', 'payee'] },
                    date_document: { gte: dayStart, lt: dayEnd }
                },
                _sum: { montant_net: true }
            });
            
            const jourNoms = ['Dim', 'Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam'];
            ca7jours.push({
                label: jourNoms[dayStart.getDay()] + ' ' + dayStart.getDate(),
                value: parseFloat(dayResult._sum.montant_net || 0)
            });
        }

        // 9. Activité récente (dernières 8 actions : factures + dépenses)
        const recentFactures = await prisma.document.findMany({
            where: { type_document: 'facture' },
            include: { client: true },
            orderBy: { created_at: 'desc' },
            take: 5
        });

        const recentDepenses = await prisma.depense.findMany({
            include: { categorie: true },
            orderBy: { created_at: 'desc' },
            take: 5
        });

        // Merge & sort by created_at
        const activiteRecente = [
            ...recentFactures.map(f => ({
                type: 'facture',
                label: `Facture ${f.numero}`,
                detail: f.client.nom,
                montant: parseFloat(f.montant_net),
                date: f.created_at,
                statut: f.statut,
                id: f.id_document
            })),
            ...recentDepenses.map(d => ({
                type: 'depense',
                label: d.categorie.libelle,
                detail: d.description || '',
                montant: parseFloat(d.montant),
                date: d.created_at,
                statut: null,
                id: d.id_depense
            }))
        ].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 8);

        // Bénéfice estimé du mois
        const beneficeMois = caMois - totalDepensesMois;

        res.render('dashboard/index', {
            title: 'Tableau de bord',
            stats: {
                caJour,
                caMois,
                proformas,
                totalDepensesMois,
                totalClients,
                beneficeMois
            },
            alertesStock,
            impayees: serialize(impayeesWithSolde),
            activiteRecente: serialize(activiteRecente),
            graphDepenses: {
                labels: Object.keys(depensesParCategorie),
                values: Object.values(depensesParCategorie)
            },
            graphCA7j: {
                labels: ca7jours.map(c => c.label),
                values: ca7jours.map(c => c.value)
            }
        });
    } catch (error) {
        console.error('Erreur lors du chargement du tableau de bord:', error);
        req.flash('error_msg', 'Erreur lors du chargement des statistiques.');
        res.render('dashboard/index', {
            title: 'Tableau de bord',
            stats: { caJour: 0, caMois: 0, proformas: 0, totalDepensesMois: 0, totalClients: 0, beneficeMois: 0 },
            alertesStock: [],
            impayees: [],
            activiteRecente: [],
            graphDepenses: { labels: [], values: [] },
            graphCA7j: { labels: [], values: [] }
        });
    }
};

const exceljs = require('exceljs');

// Vue de la page Rapports
exports.getRapports = async (req, res) => {
    try {
        const categories = await prisma.categorieDepense.findMany();
        res.render('dashboard/rapports', {
            title: 'Rapports d\'activité',
            categories
        });
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Erreur lors du chargement des rapports.');
        res.redirect('/dashboard');
    }
};

// Export Ventes (période personnalisée)
exports.exportRapportsVentes = async (req, res) => {
    try {
        const { date_debut, date_fin, statut } = req.query;
        if (!date_debut || !date_fin) return res.redirect('/dashboard/rapports');

        const startDate = new Date(date_debut);
        const endDate = new Date(date_fin);
        endDate.setHours(23, 59, 59, 999);

        let statutsFiltre = ['valide', 'partiellement_payee', 'payee', 'annule', 'brouillon'];
        if (statut === 'valide') statutsFiltre = ['valide'];
        if (statut === 'partiellement_payee') statutsFiltre = ['partiellement_payee'];
        if (statut === 'payee') statutsFiltre = ['payee'];

        const documents = await prisma.document.findMany({
            where: {
                type_document: 'facture',
                date_document: { gte: startDate, lte: endDate },
                statut: { in: statutsFiltre }
            },
            include: { client: true },
            orderBy: { date_document: 'desc' }
        });

        const workbook = new exceljs.Workbook();
        const sheet = workbook.addWorksheet(`Ventes ${date_debut} au ${date_fin}`);
        sheet.columns = [
            { header: 'Date', key: 'date', width: 15 },
            { header: 'N° Facture', key: 'numero', width: 20 },
            { header: 'Client', key: 'client', width: 30 },
            { header: 'Statut', key: 'statut', width: 20 },
            { header: 'Montant Brut', key: 'brut', width: 15 },
            { header: 'Montant Net', key: 'net', width: 15 }
        ];

        sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
        sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } };

        documents.forEach(doc => {
            sheet.addRow({
                date: new Date(doc.date_document).toLocaleDateString('fr-FR'),
                numero: doc.numero,
                client: doc.client.nom,
                statut: doc.statut,
                brut: parseFloat(doc.montant_brut),
                net: parseFloat(doc.montant_net)
            });
        });

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="rapport_ventes_${date_debut}_${date_fin}.xlsx"`);
        await workbook.xlsx.write(res);
        res.end();
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Erreur lors de l\'export des ventes.');
        res.redirect('/dashboard/rapports');
    }
};

// Export Dépenses (période personnalisée)
exports.exportRapportsDepenses = async (req, res) => {
    try {
        const { date_debut, date_fin, id_categorie } = req.query;
        if (!date_debut || !date_fin) return res.redirect('/dashboard/rapports');

        const startDate = new Date(date_debut);
        const endDate = new Date(date_fin);
        endDate.setHours(23, 59, 59, 999);

        const where = { date_depense: { gte: startDate, lte: endDate } };
        if (id_categorie && id_categorie !== 'toutes') {
            where.id_categorie_depense = parseInt(id_categorie);
        }

        const depenses = await prisma.depense.findMany({
            where,
            include: { categorie: true, article: true },
            orderBy: { date_depense: 'desc' }
        });

        const workbook = new exceljs.Workbook();
        const sheet = workbook.addWorksheet(`Dépenses ${date_debut} au ${date_fin}`);
        sheet.columns = [
            { header: 'Date', key: 'date', width: 15 },
            { header: 'Catégorie', key: 'cat', width: 25 },
            { header: 'Description / Article', key: 'desc', width: 40 },
            { header: 'Montant', key: 'montant', width: 15 }
        ];

        sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
        sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEF4444' } };

        depenses.forEach(dep => {
            let desc = dep.description || '';
            if (dep.article) desc = `${dep.article.nom} - ${desc}`;
            sheet.addRow({
                date: new Date(dep.date_depense).toLocaleDateString('fr-FR'),
                cat: dep.categorie.libelle,
                desc: desc,
                montant: parseFloat(dep.montant)
            });
        });

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="rapport_depenses_${date_debut}_${date_fin}.xlsx"`);
        await workbook.xlsx.write(res);
        res.end();
    } catch (error) {
        console.error(error);
        req.flash('error_msg', 'Erreur lors de l\'export des dépenses.');
        res.redirect('/dashboard/rapports');
    }
};
