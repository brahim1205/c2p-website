import { Prisma } from '@prisma/client';

/**
 * Keeps the wallet columns, which guard every debit, in step with the open withdrawal requests:
 * the requested money stays in the balance but can no longer be spent.
 * Without `userIds`, every wallet is checked.
 */
export async function reserveOpenPayouts(client: Pick<Prisma.TransactionClient, '$executeRaw'>, userIds?: string[]) {
  if (userIds?.length === 0) return;
  const scope = userIds ? Prisma.sql`AND w."userId" IN (${Prisma.join(userIds)})` : Prisma.empty;
  await client.$executeRaw`
    UPDATE "Wallet" AS w
    SET "pendingPayoutAmount" = open.total,
        "availableBalance" = GREATEST(0, w."balance" - open.total),
        "updatedAt" = NOW() AT TIME ZONE 'UTC'
    FROM (
      SELECT owner."id", COALESCE(SUM(request."amount"), 0)::int AS total
      FROM "Wallet" AS owner
      LEFT JOIN "PayoutRequest" AS request
        ON request."userId" = owner."userId" AND request."status" IN ('pending', 'approved')
      GROUP BY owner."id"
    ) AS open
    WHERE open."id" = w."id" ${scope}
      AND (w."pendingPayoutAmount" <> open.total OR w."availableBalance" <> GREATEST(0, w."balance" - open.total))`;
}
