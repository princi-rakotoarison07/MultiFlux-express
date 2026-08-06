const menu = [
    {
        title: 'Principal',
        items: [
            {
                label: 'Tableau de bord',
                url: '/dashboard',
                icon: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>'
            },
            {
                label: 'Rapports',
                url: '/dashboard/rapports',
                icon: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/><polyline points="10 9 9 9 8 9"/>'
            }
        ]
    },
    {
        title: 'Catalogue',
        items: [
            {
                label: 'Articles',
                url: '/catalogue/articles',
                icon: '<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/><polyline points="3.27 6.96 12 12.01 20.73 6.96"/><line x1="12" y1="22.08" x2="12" y2="12"/>'
            }
        ]
    },
    {
        title: 'Ventes',
        items: [
            {
                label: 'Proformas',
                url: '/documents/proformas',
                icon: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>'
            },
            {
                label: 'Factures',
                url: '/documents/factures',
                icon: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="12" y1="18" x2="12" y2="12"/><line x1="9" y1="15" x2="15" y2="15"/>'
            }
        ]
    },
    {
        title: 'Gestion',
        items: [
            {
                label: 'Clients',
                url: '/clients',
                icon: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'
            },
            {
                label: 'Stock',
                url: '/stock',
                icon: '<polyline points="22 12 18 12 15 21 9 3 6 12 2 12"/>'
            },
            {
                label: 'Dépenses',
                url: '/depenses',
                icon: '<path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>'
            }
        ]
    },
    {
        title: 'Configuration',
        requiresAdmin: true,
        items: [
            {
                label: 'Utilisateurs',
                url: '/config/users',
                icon: '<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>'
            },
            {
                label: 'Rôles',
                url: '/config/roles',
                icon: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"/>'
            },
            {
                label: 'Cat. Articles',
                url: '/config/categories-articles',
                icon: '<path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5"/>'
            },
            {
                label: 'Cat. Dépenses',
                url: '/config/categories-depenses',
                icon: '<path d="M22 12h-4l-3 9L9 3l-3 9H2"/>'
            },
            {
                label: 'Modes Paiement',
                url: '/config/modes-paiement',
                icon: '<rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/>'
            }
        ]
    }
];

module.exports = menu;
