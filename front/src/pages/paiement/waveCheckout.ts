import type { WavePaymentIntent } from '@/lib/paymentsApi';
import type { FinanceTransaction } from '@/lib/saasApi';
import { C2P_WAVE_PAYMENT_URL } from '@/lib/wavePayment';

interface CheckoutTarget {
  type: string;
  id: string;
  amount: number;
}

/**
 * Finds the Wave payment already opened for this purchase. C2P confirms payments by hand, so the
 * buyer usually leaves the page and comes back later to finish.
 */
export function findOpenWavePayment(transactions: FinanceTransaction[], target: CheckoutTarget): WavePaymentIntent | null {
  const candidates = transactions.filter((transaction) => (
    transaction.operation_kind === 'wave_checkout'
    && transaction.target_type === target.type
    && String(transaction.target_id ?? '') === target.id
    && !transaction.consumed_at
    && Number(transaction.amount) >= target.amount
  ));
  const open = candidates.find((transaction) => transaction.status === 'completed')
    ?? candidates.find((transaction) => transaction.status === 'pending');
  if (!open) return null;
  return {
    transaction: { ...open, id: String(open.id) },
    reference: open.reference,
    paymentUrl: C2P_WAVE_PAYMENT_URL,
  };
}
