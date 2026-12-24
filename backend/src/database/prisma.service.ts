import { ConflictException, Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@prisma/client';
import { ConfigService } from '../config/config.service.js';

const IMMUTABLE_LEDGER_OPERATIONS = new Set([
  'update',
  'updateMany',
  'updateManyAndReturn',
  'upsert',
  'delete',
  'deleteMany',
]);

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private connected = false;

  constructor(private readonly config: ConfigService) {
    // Prisma 7 : la connexion passe par un adaptateur pilote (node-postgres).
    super({ adapter: new PrismaPg({ connectionString: config.databaseUrl }) });
    // Le middleware $use n'existe plus : le garde-fou d'immuabilite du ledger devient une extension
    // de requete. Le client etendu est renvoye a la place de l'instance (il delegue a celle-ci pour
    // les autres membres), y compris dans les transactions interactives. Les triggers PostgreSQL
    // restent la garantie de fond (migration 202605191230_finance_ledger_immutability).
    return this.$extends({
      query: {
        financeLedgerEntry: {
          $allOperations({ operation, args, query }) {
            if (IMMUTABLE_LEDGER_OPERATIONS.has(operation)) {
              throw new ConflictException('Les écritures du ledger financier sont immuables.');
            }
            return query(args);
          },
        },
      },
    }) as unknown as PrismaService;
  }

  async onModuleInit() {
    try {
      await this.$connect();
      this.connected = true;
    } catch (error) {
      this.connected = false;
      if (this.config.prismaConnectionRequired) {
        throw error;
      }
      console.warn('[PrismaService] Database connection skipped:', error);
    }
  }

  get isConnected() {
    return this.connected;
  }

  async onModuleDestroy() {
    try {
      await this.$disconnect();
    } catch {
      // noop
    }
  }
}
