const prisma = require('../config/prisma');

class RoleModel {
    static async findAll() {
        return prisma.role.findMany({
            orderBy: { libelle: 'asc' },
        });
    }

    static async findById(id) {
        return prisma.role.findUnique({
            where: { id_role: id },
        });
    }

    static async create(data) {
        return prisma.role.create({
            data: {
                code: data.code,
                libelle: data.libelle,
                description: data.description,
            },
        });
    }

    static async update(id, data) {
        return prisma.role.update({
            where: { id_role: id },
            data: {
                code: data.code,
                libelle: data.libelle,
                description: data.description,
            },
        });
    }

    static async delete(id) {
        return prisma.role.delete({
            where: { id_role: id },
        });
    }
}

module.exports = RoleModel;
