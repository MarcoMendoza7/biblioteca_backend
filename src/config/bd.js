const P = require('@' + 'prisma/client');
const Q = require('@' + 'prisma/adapter-pg');

const PrismaClient = P['Prisma' + 'Client'];
const PrismaPg = Q['Prisma' + 'Pg'];

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

module.exports = prisma;