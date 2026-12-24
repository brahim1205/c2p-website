// Client Prisma pour les scripts Node (hors Nest).
// Prisma 7 exige un adaptateur pilote et ne charge plus .env tout seul : on lit backend/.env
// si DATABASE_URL n'est pas deja fourni par l'environnement.
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';

const backendEnvFile = fileURLToPath(new URL('../.env', import.meta.url));

export function createPrismaClient() {
  if (!process.env.DATABASE_URL && existsSync(backendEnvFile)) {
    process.loadEnvFile(backendEnvFile);
  }
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL est requis pour se connecter a la base.');
  }
  return new PrismaClient({ adapter: new PrismaPg({ connectionString }) });
}
