import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import type { HttpException } from '@nestjs/common';
import type { Row } from '../data/mock-store.js';
import { isEscrowFunded } from '../data/data-escrow-funding.js';
import { assertTransactionRefundable, assertTrialAvailable, isWalletTopupRequest, requireUsableExternalPayment } from './external-payment-proof.js';

const claim = { transactionId: 'wave-1', userId: 'u1', amount: 5000, targetType: 'formation', targetId: 'c1' } as const;
const wave = (patch: Row = {}, metadata: Row = {}): Row => ({
  id: 'wave-1', user_id: 'u1', type: 'payment', status: 'completed', amount: 5000,
  metadata: { operation_kind: 'wave_checkout', target_type: 'formation', target_id: 'c1', ...metadata },
  ...patch,
});
const use = (tables: Record<string, Row[]>, patch: Partial<Record<keyof typeof claim, unknown>> = {}) =>
  requireUsableExternalPayment((table) => tables[table] ?? [], { ...claim, ...patch } as typeof claim);
const status = (code: number) => (error: HttpException) => error.getStatus() === code;

describe('external payment proof', () => {
  it('accepts a confirmed payment for the exact purchase', () => {
    assert.equal(use({ payment_transactions: [wave()] }).id, 'wave-1');
  });

  it('refuses anything that is not this buyer’s confirmed payment for this purchase', () => {
    const invalid = [
      wave({ status: 'pending' }),
      wave({ type: 'deposit' }),
      wave({ user_id: 'u2' }),
      wave({ amount: 4999 }),
      wave({}, { operation_kind: 'wallet_withdraw' }),
      wave({}, { target_id: 'c2' }),
      wave({}, { target_type: 'prestation' }),
      wave({ metadata: null }),
    ];
    for (const row of invalid) assert.throws(() => use({ payment_transactions: [row] }), status(402));
    assert.throws(() => use({}), status(402));
  });

  it('works only once, even for payments used before they were marked', () => {
    assert.throws(() => use({ payment_transactions: [wave({ consumed_at: '2026-12-24' })] }), status(409));
    for (const table of ['course_enrollments', 'user_subscriptions', 'bookings']) {
      assert.throws(() => use({ payment_transactions: [wave()], [table]: [{ id: 1, payment_transaction_id: 'wave-1' }] }), status(409), table);
    }
  });

  it('refuses a refunded payment', () => {
    const refund = { id: 'r1', type: 'refund', metadata: { refund_for_transaction_id: 'wave-1' } };
    assert.throws(() => use({ payment_transactions: [wave(), refund] }), status(409));
  });
});

describe('free trial', () => {
  it('is available once, before the first subscription, even a cancelled one', () => {
    assertTrialAvailable([{ id: 's1', user_id: 'u2', status: 'active' }], 'u1');
    for (const state of ['active', 'trialing', 'expired', 'cancelled']) {
      assert.throws(() => assertTrialAvailable([{ id: 's1', user_id: 'u1', status: state }], 'u1'), status(409), state);
    }
  });
});

describe('money leaving to a wallet', () => {
  it('refunds only settled payments, never a deposit', () => {
    assertTransactionRefundable(wave());
    assertTransactionRefundable(wave({ type: 'withdrawal' }));
    for (const row of [wave({ status: 'pending' }), wave({ status: 'failed' }), wave({ type: 'deposit' }), wave({ type: 'refund' })]) {
      assert.throws(() => assertTransactionRefundable(row), status(409));
    }
  });

  it('recognises top-up requests only', () => {
    assert.equal(isWalletTopupRequest(wave({ type: 'deposit' }, { operation_kind: 'wallet_topup_request' })), true);
    assert.equal(isWalletTopupRequest(wave({ type: 'deposit', method: 'dexpay' }, { operation_kind: null })), false);
    assert.equal(isWalletTopupRequest(wave()), false);
  });

  it('considers an escrow funded only when money came in, whatever its workflow status', () => {
    const find = (state: string) => () => ({ id: 't', status: state });
    assert.equal(isEscrowFunded({ status: 'in_progress' }, find('completed')), false);
    assert.equal(isEscrowFunded({ status: 'in_progress', payment_transaction_id: 't' }, find('pending')), false);
    assert.equal(isEscrowFunded({ status: 'assigned', payment_transaction_id: 't' }, find('completed')), true);
    assert.equal(isEscrowFunded({ status: 'assigned', funded_at: '2026-12-24' }, () => null), true);
  });
});
