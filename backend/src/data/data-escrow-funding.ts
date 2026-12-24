import type { Row } from './mock-store.js';

/**
 * An escrow holds money only when it was funded from a wallet, or when its external payment was
 * confirmed. The workflow status is not a proof: an unpaid mission can still move forward.
 */
export function isEscrowFunded(escrow: Row, findTransaction: (id: unknown) => Row | null | undefined) {
  if (escrow.funded_at) return true;
  if (!escrow.payment_transaction_id) return false;
  return String(findTransaction(escrow.payment_transaction_id)?.status ?? '') === 'completed';
}
