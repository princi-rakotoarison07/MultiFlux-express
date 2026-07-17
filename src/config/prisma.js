const { PrismaClient } = require('@prisma/client');

// Initialize standard Prisma client (no adapters needed in v5)
const prisma = new PrismaClient();

module.exports = prisma;
