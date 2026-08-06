const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const puppeteer = require('puppeteer');
const exceljs = require('exceljs');
const path = require('path');
const fs = require('fs');
const ejs = require('ejs');

const serialize = (data) => JSON.parse(JSON.stringify(data, (key, value) =>
    typeof value === 'bigint' ? value.toString() : value
));

// ==========================================
// EXPORT PDF
// ==========================================
exports.exportDocumentPdf = async (req, res) => {
    try {
        const id = BigInt(req.params.id);
        const doc = await prisma.document.findUnique({
            where: { id_document: id },
            include: {
                client: true,
                utilisateur: true,
                lignes: {
                    include: { article: true },
                    orderBy: { ordre_affichage: 'asc' }
                },
                paiements: {
                    include: { mode_paiement: true },
                    orderBy: { date_paiement: 'asc' }
                }
            }
        });

        if (!doc) {
            req.flash('error_msg', 'Document introuvable.');
            return res.redirect('back');
        }

        const serializedDoc = serialize(doc);
        const totalPaye = doc.paiements.reduce((s, p) => s + parseFloat(p.montant), 0);
        const soldeDu = parseFloat(doc.montant_net) - totalPaye;

        // Path to the template
        const templatePath = path.join(__dirname, '../views/documents/print.ejs');
        
        // Let's get the absolute path to the logo to embed it in PDF if needed, or pass it as base64
        const logoPath = path.join(__dirname, '../../public/logo/logo_Mr_tojo.png');
        let logoBase64 = '';
        if (fs.existsSync(logoPath)) {
            const logoData = fs.readFileSync(logoPath);
            logoBase64 = 'data:image/png;base64,' + logoData.toString('base64');
        }

        // Render HTML
        const html = await ejs.renderFile(templatePath, {
            doc: serializedDoc,
            totalPaye,
            soldeDu,
            logoBase64
        });

        // Launch puppeteer
        const browser = await puppeteer.launch({
            headless: 'new',
            args: ['--no-sandbox', '--disable-setuid-sandbox']
        });
        const page = await browser.newPage();
        await page.setContent(html, { waitUntil: 'networkidle0' });
        
        const pdfBuffer = await page.pdf({
            format: 'A4',
            printBackground: true,
            margin: { top: '1cm', right: '1cm', bottom: '1cm', left: '1cm' }
        });

        await browser.close();

        const filename = `${doc.type_document}_${doc.numero}.pdf`;
        res.setHeader('Content-disposition', `attachment; filename="${filename}"`);
        res.setHeader('Content-type', 'application/pdf');
        res.end(pdfBuffer);

    } catch (error) {
        console.error('Erreur exportDocumentPdf:', error);
        req.flash('error_msg', 'Erreur lors de la génération du PDF.');
        res.redirect('back');
    }
};

// ==========================================
// EXPORT EXCEL (DOCUMENT UNIQUE)
// ==========================================
exports.exportDocumentExcel = async (req, res) => {
    try {
        const id = BigInt(req.params.id);
        const doc = await prisma.document.findUnique({
            where: { id_document: id },
            include: {
                client: true,
                lignes: { include: { article: true }, orderBy: { ordre_affichage: 'asc' } }
            }
        });

        if (!doc) {
            req.flash('error_msg', 'Document introuvable.');
            return res.redirect('back');
        }

        const workbook = new exceljs.Workbook();
        const sheet = workbook.addWorksheet(doc.numero);

        sheet.columns = [
            { header: 'Article', key: 'article', width: 40 },
            { header: 'Code', key: 'code', width: 20 },
            { header: 'Quantité', key: 'qte', width: 15 },
            { header: 'Unité', key: 'unite', width: 10 },
            { header: 'P.U.', key: 'pu', width: 15 },
            { header: 'Réduction', key: 'remise', width: 15 },
            { header: 'Montant', key: 'montant', width: 15 }
        ];

        // Style the header
        sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
        sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } };

        doc.lignes.forEach(l => {
            let remiseStr = '';
            if (l.type_reduction_ligne === 'montant') remiseStr = `-${parseFloat(l.valeur_reduction_ligne)} Ar`;
            else if (l.type_reduction_ligne === 'pourcentage') remiseStr = `-${parseFloat(l.valeur_reduction_ligne)}%`;

            sheet.addRow({
                article: l.article.nom,
                code: l.article.code,
                qte: parseFloat(l.quantite),
                unite: l.article.unite_mesure,
                pu: parseFloat(l.prix_unitaire_applique),
                remise: remiseStr,
                montant: parseFloat(l.montant_ligne)
            });
        });

        // Add empty row
        sheet.addRow({});
        
        // Totals
        const alignRight = { alignment: { horizontal: 'right' } };
        const boldFont = { font: { bold: true } };

        sheet.addRow(['', '', '', '', '', 'Montant Brut', parseFloat(doc.montant_brut)]).commit();
        sheet.addRow(['', '', '', '', '', 'Remises Lignes', `-${parseFloat(doc.montant_remise) - (doc.type_reduction_globale === 'montant' ? parseFloat(doc.valeur_reduction_globale) : 0)}`]).commit(); // Approximate if needed
        sheet.addRow(['', '', '', '', '', 'Remise Globale', `-${doc.type_reduction_globale !== 'aucune' ? parseFloat(doc.valeur_reduction_globale) : 0}`]).commit();
        const netRow = sheet.addRow(['', '', '', '', '', 'NET À PAYER', parseFloat(doc.montant_net)]);
        netRow.font = { bold: true };
        netRow.getCell(7).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFFEF2F2' } };

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="${doc.type_document}_${doc.numero}.xlsx"`);

        await workbook.xlsx.write(res);
        res.end();

    } catch (error) {
        console.error('Erreur exportDocumentExcel:', error);
        req.flash('error_msg', 'Erreur lors de la génération d\'Excel.');
        res.redirect('back');
    }
};

// ==========================================
// EXPORT EXCEL GLOBAL (LISTE)
// ==========================================
exports.exportListeExcel = async (req, res) => {
    try {
        const type_document = req.query.type || 'facture';
        
        const documents = await prisma.document.findMany({
            where: { type_document },
            include: { client: true, utilisateur: true },
            orderBy: { date_document: 'desc' }
        });

        const workbook = new exceljs.Workbook();
        const sheet = workbook.addWorksheet(`Liste ${type_document}s`);

        sheet.columns = [
            { header: 'Numéro', key: 'numero', width: 20 },
            { header: 'Date', key: 'date', width: 15 },
            { header: 'Client', key: 'client', width: 30 },
            { header: 'Statut', key: 'statut', width: 20 },
            { header: 'Brut', key: 'brut', width: 15 },
            { header: 'Remises', key: 'remises', width: 15 },
            { header: 'Net', key: 'net', width: 15 }
        ];

        sheet.getRow(1).font = { bold: true, color: { argb: 'FFFFFFFF' } };
        sheet.getRow(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF4F46E5' } };

        documents.forEach(doc => {
            sheet.addRow({
                numero: doc.numero,
                date: new Date(doc.date_document).toLocaleDateString('fr-FR'),
                client: doc.client.nom,
                statut: doc.statut,
                brut: parseFloat(doc.montant_brut),
                remises: parseFloat(doc.montant_remise),
                net: parseFloat(doc.montant_net)
            });
        });

        res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
        res.setHeader('Content-Disposition', `attachment; filename="liste_${type_document}s.xlsx"`);

        await workbook.xlsx.write(res);
        res.end();
    } catch (error) {
        console.error('Erreur exportListeExcel:', error);
        req.flash('error_msg', 'Erreur lors de l\'export de la liste.');
        res.redirect('back');
    }
};
