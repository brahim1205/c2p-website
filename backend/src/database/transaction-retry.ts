/**
 * Two requests of the same learner (lesson progress + course progress, a note + the learning-time
 * sync...) may write the same AppRow keys at the same time. Postgres then aborts one transaction as a
 * deadlock / write conflict (Prisma code P2034), which used to surface as a 500. Writing the rows in a
 * stable order removes most of these deadlocks, and the rare remaining ones are safe to retry because
 * each transaction rewrites whole rows.
 */
export const WRITE_CONFLICT_CODE = 'P2034';

export function isWriteConflict(error: unknown) {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === WRITE_CONFLICT_CODE;
}

export async function retryOnWriteConflict<T>(
  run: () => Promise<T>,
  options: { attempts?: number; delayMs?: (attempt: number) => number } = {},
) {
  const attempts = Math.max(1, options.attempts ?? 3);
  const delayMs = options.delayMs ?? ((attempt: number) => 20 * attempt + Math.floor(Math.random() * 30));
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await run();
    } catch (error) {
      if (!isWriteConflict(error) || attempt >= attempts) throw error;
      await new Promise((resolve) => setTimeout(resolve, delayMs(attempt)));
    }
  }
}

/** Tables, then row ids, in a fixed order so concurrent transactions lock rows in the same sequence. */
export function inLockOrder<T>(entries: ReadonlyArray<readonly [string, T[]]>, idOf: (item: T) => string) {
  return [...entries]
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([table, items]) => [table, [...items].sort((left, right) => idOf(left).localeCompare(idOf(right)))] as const);
}
