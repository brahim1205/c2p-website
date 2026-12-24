import { defineConfig } from 'prisma/config';

// Prisma 7 : l'URL de connexion n'est plus dans schema.prisma. Elle ne sert qu'aux commandes
// qui touchent la base (db push, db execute, migrate) ; `prisma generate` n'en a pas besoin.
export default defineConfig({
  schema: 'prisma/schema.prisma',
  datasource: {
    url: process.env.DATABASE_URL ?? '',
  },
});
