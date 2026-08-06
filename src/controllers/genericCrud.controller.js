const { PrismaClient } = require('@prisma/client');
const prisma = new PrismaClient();
const entitiesConfig = require('../config/entities');

exports.getList = async (req, res) => {
    const entityName = req.params.entity;
    const config = entitiesConfig[entityName];

    if (!config) {
        return res.status(404).render('error', { message: 'Page non trouvée' });
    }

    try {
        const records = await prisma[config.model].findMany();
        res.render('config/generic/index', {
            title: config.title,
            entityName: entityName,
            config: config,
            records: records
        });
    } catch (error) {
        console.error(`Erreur getList ${entityName}:`, error);
        req.flash('error_msg', 'Erreur lors de la récupération des données.');
        res.redirect('/dashboard');
    }
};

exports.getCreate = (req, res) => {
    const entityName = req.params.entity;
    const config = entitiesConfig[entityName];

    if (!config) {
        return res.status(404).render('error', { message: 'Page non trouvée' });
    }

    res.render('config/generic/form', {
        title: `Ajouter - ${config.title}`,
        entityName: entityName,
        config: config,
        record: null
    });
};

exports.postCreate = async (req, res) => {
    const entityName = req.params.entity;
    const config = entitiesConfig[entityName];

    if (!config) {
        return res.redirect('/dashboard');
    }

    try {
        const data = {};
        config.fields.forEach(field => {
            if (field.type === 'switch') {
                data[field.name] = req.body[field.name] === 'on' || req.body[field.name] === 'true';
            } else {
                data[field.name] = req.body[field.name];
            }
        });

        await prisma[config.model].create({ data });
        req.flash('success_msg', 'Enregistrement créé avec succès.');
        res.redirect(`/config/${entityName}`);
    } catch (error) {
        console.error(`Erreur postCreate ${entityName}:`, error);
        req.flash('error_msg', 'Erreur lors de la création de l\'enregistrement.');
        res.redirect(`/config/${entityName}/create`);
    }
};

exports.getEdit = async (req, res) => {
    const entityName = req.params.entity;
    const config = entitiesConfig[entityName];

    if (!config) {
        return res.status(404).render('error', { message: 'Page non trouvée' });
    }

    try {
        const id = parseInt(req.params.id);
        const record = await prisma[config.model].findUnique({
            where: { [config.idField]: id }
        });

        if (!record) {
            req.flash('error_msg', 'Enregistrement introuvable.');
            return res.redirect(`/config/${entityName}`);
        }

        res.render('config/generic/form', {
            title: `Modifier - ${config.title}`,
            entityName: entityName,
            config: config,
            record: record
        });
    } catch (error) {
        console.error(`Erreur getEdit ${entityName}:`, error);
        req.flash('error_msg', 'Erreur lors du chargement de l\'enregistrement.');
        res.redirect(`/config/${entityName}`);
    }
};

exports.postEdit = async (req, res) => {
    const entityName = req.params.entity;
    const config = entitiesConfig[entityName];

    if (!config) {
        return res.redirect('/dashboard');
    }

    try {
        const id = parseInt(req.params.id);
        const data = {};
        config.fields.forEach(field => {
            if (field.type === 'switch') {
                data[field.name] = req.body[field.name] === 'on' || req.body[field.name] === 'true';
            } else {
                data[field.name] = req.body[field.name];
            }
        });

        if (config.hooks && config.hooks.beforeUpdate) {
            await config.hooks.beforeUpdate(id, data, prisma);
        }

        await prisma[config.model].update({
            where: { [config.idField]: id },
            data
        });

        req.flash('success_msg', 'Enregistrement mis à jour avec succès.');
        res.redirect(`/config/${entityName}`);
    } catch (error) {
        console.error(`Erreur postEdit ${entityName}:`, error);
        req.flash('error_msg', error.message || 'Erreur lors de la mise à jour.');
        res.redirect(`/config/${entityName}`);
    }
};

exports.postDelete = async (req, res) => {
    const entityName = req.params.entity;
    const config = entitiesConfig[entityName];

    if (!config) {
        return res.redirect('/dashboard');
    }

    try {
        const id = parseInt(req.params.id);
        if (config.hooks && config.hooks.beforeDelete) {
            await config.hooks.beforeDelete(id, prisma);
        }

        await prisma[config.model].delete({
            where: { [config.idField]: id }
        });
        req.flash('success_msg', 'Enregistrement supprimé avec succès.');
    } catch (error) {
        console.error(`Erreur postDelete ${entityName}:`, error);
        req.flash('error_msg', error.message || 'Impossible de supprimer cet enregistrement. Il est probablement utilisé ailleurs.');
    }
    res.redirect(`/config/${entityName}`);
};
