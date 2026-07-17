const DocumentModel = require('../models/Document.model');
const ExpenseModel = require('../models/Expense.model');

exports.getIndex = async (req, res) => {
    try {
        const caJour = await DocumentModel.getDailyRevenue();
        const facturesMois = await DocumentModel.getMonthlyValidatedInvoicesCount();
        const proformas = await DocumentModel.getPendingProformasCount();
        const depenses = await ExpenseModel.getMonthlyTotal();

        res.render('dashboard/index', {
            title: 'Tableau de bord',
            stats: {
                caJour,
                facturesMois,
                proformas,
                depenses
            }
        });
    } catch (error) {
        console.error('Erreur lors du chargement du tableau de bord:', error);
        req.flash('error_msg', 'Erreur lors du chargement des statistiques.');
        res.render('dashboard/index', {
            title: 'Tableau de bord',
            stats: { caJour: 0, facturesMois: 0, proformas: 0, depenses: 0 }
        });
    }
};
