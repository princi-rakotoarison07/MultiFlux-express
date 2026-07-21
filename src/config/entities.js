module.exports = {
    'categories-articles': {
        model: 'categorieArticle',
        idField: 'id_categorie',
        title: 'Catégories d\'articles',
        description: 'Gérez les catégories d\'articles de votre catalogue.',
        fields: [
            { name: 'code', label: 'Code', type: 'text', required: true, placeholder: 'Ex: CAT_SRV' },
            { name: 'libelle', label: 'Libellé', type: 'text', required: true, placeholder: 'Ex: Services Photo' },
            { 
                name: 'type_categorie', 
                label: 'Type de catégorie', 
                type: 'select', 
                options: [
                    { value: 'service', label: 'Service' }, 
                    { value: 'produit', label: 'Produit' }
                ], 
                required: true
            },
            { name: 'description', label: 'Description', type: 'textarea', placeholder: 'Description optionnelle...' },
            { name: 'actif', label: 'Catégorie active', type: 'switch', default: true }
        ],
        columns: [
            { field: 'code', label: 'Code' },
            { field: 'libelle', label: 'Libellé' },
            { field: 'type_categorie', label: 'Type', type: 'badge-type' },
            { field: 'actif', label: 'Statut', type: 'badge-active' }
        ],
        hooks: {
            beforeDelete: async (id, prisma) => {
                const count = await prisma.article.count({
                    where: { id_categorie: id, actif: true }
                });
                if (count > 0) {
                    throw new Error(`Impossible de supprimer : ${count} article(s) actif(s) utilisent cette catégorie.`);
                }
            }
        }
    },
    'categories-depenses': {
        model: 'categorieDepense',
        idField: 'id_categorie_depense',
        title: 'Catégories de dépenses',
        description: 'Paramétrez les types de dépenses possibles.',
        fields: [
            { name: 'code', label: 'Code', type: 'text', required: true, placeholder: 'Ex: DEP_ACHAT' },
            { name: 'libelle', label: 'Libellé', type: 'text', required: true, placeholder: 'Ex: Achat consommables' },
            { name: 'description', label: 'Description', type: 'textarea', placeholder: 'Description optionnelle...' },
            { name: 'necessite_article', label: 'Nécessite un article lié', type: 'switch', default: false, 
              hint: 'Si activé, le formulaire de saisie de dépense affichera les champs Article, Quantité et Prix unitaire.' },
            { name: 'actif', label: 'Catégorie active', type: 'switch', default: true }
        ],
        columns: [
            { field: 'code', label: 'Code' },
            { field: 'libelle', label: 'Libellé' },
            { field: 'necessite_article', label: 'Article requis', type: 'badge-boolean' },
            { field: 'actif', label: 'Statut', type: 'badge-active' }
        ],
        hooks: {
            beforeDelete: async (id, prisma) => {
                const count = await prisma.depense.count({
                    where: { id_categorie_depense: id }
                });
                if (count > 0) {
                    throw new Error(`Impossible de supprimer : ${count} dépense(s) utilisent cette catégorie.`);
                }
            }
        }
    },
    'modes-paiement': {
        model: 'modePaiement',
        idField: 'id_mode_paiement',
        title: 'Modes de paiement',
        description: 'Gérez les modes de paiement acceptés par la caisse.',
        fields: [
            { name: 'code', label: 'Code', type: 'text', required: true, placeholder: 'Ex: ESP' },
            { name: 'libelle', label: 'Libellé', type: 'text', required: true, placeholder: 'Ex: Espèces' },
            { name: 'actif', label: 'Mode de paiement actif', type: 'switch', default: true }
        ],
        columns: [
            { field: 'code', label: 'Code' },
            { field: 'libelle', label: 'Libellé' },
            { field: 'actif', label: 'Statut', type: 'badge-active' }
        ],
        hooks: {
            beforeDelete: async (id, prisma) => {
                const count = await prisma.paiement.count({
                    where: { id_mode_paiement: id }
                });
                if (count > 0) {
                    throw new Error(`Impossible de supprimer : ${count} paiement(s) utilisent ce mode de paiement.`);
                }
            }
        }
    }
};
