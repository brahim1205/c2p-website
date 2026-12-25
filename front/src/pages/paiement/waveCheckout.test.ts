import { describe, expect, it } from 'vitest';
import type { FinanceTransaction } from '@/lib/saasApi';
import { findOpenWavePayment } from './waveCheckout';

const target = { type: 'abonnement', id: 'plan-pro', amount: 5000 };
const payment = (overrides: Partial<FinanceTransaction> = {}): FinanceTransaction => ({
  id: 'wave-1', type: 'payment', amount: 5000, currency: 'XAF', method: 'wave', status: 'pending', description: '', date: '2026-12-24',
  reference: 'C2P-AAA', operation_kind: 'wave_checkout', target_type: 'abonnement', target_id: 'plan-pro', ...overrides,
});

describe('reprise d’un paiement Wave', () => {
  it('retrouve le paiement ouvert pour cet achat', () => {
    expect(findOpenWavePayment([payment()], target)).toMatchObject({ reference: 'C2P-AAA', transaction: { id: 'wave-1' } });
  });

  it('préfère un paiement déjà confirmé', () => {
    const rows = [payment(), payment({ id: 'wave-2', reference: 'C2P-BBB', status: 'completed' })];
    expect(findOpenWavePayment(rows, target)?.reference).toBe('C2P-BBB');
  });

  it('ignore les paiements utilisés, refusés, trop faibles ou ouverts pour autre chose', () => {
    const rows = [
      payment({ status: 'completed', consumed_at: '2026-12-24' }),
      payment({ status: 'failed' }),
      payment({ amount: 4999 }),
      payment({ target_id: 'plan-premium' }),
      payment({ target_type: 'visibilite' }),
      payment({ operation_kind: 'wallet_topup_request', type: 'deposit' }),
    ];
    expect(findOpenWavePayment(rows, target)).toBeNull();
  });
});
