import { ConflictException, HttpException, HttpStatus } from '@nestjs/common';
import type { Row } from '../data/mock-store.js';

/** Pending wallet top-up: money is credited only once an operator confirms the payment was received. */
export const WALLET_TOPUP_REQUEST_KIND = 'wallet_topup_request';
/** Checkout opened for one precise purchase (course, subscription or service). */
export const WAVE_CHECKOUT_KIND = 'wave_checkout';

export type ExternalPaymentTarget = 'formation' | 'abonnement' | 'prestation' | 'visibilite';

export interface ExternalPaymentClaim {
  transactionId: string;
  userId: string;
  amount: number;
  targetType: ExternalPaymentTarget;
  targetId: string;
}

type ReadRows = (table: string) => Row[];

/** Tables holding a purchase already settled by an external payment. */
const PURCHASE_TABLES = ['course_enrollments', 'user_subscriptions', 'bookings'];

function readMetadata(row: Row): Record<string, unknown> {
  return row.metadata && typeof row.metadata === 'object' && !Array.isArray(row.metadata)
    ? row.metadata as Record<string, unknown>
    : {};
}

export function isWaveCheckout(row: Row) {
  return String(row.type) === 'payment' && String(readMetadata(row).operation_kind ?? '') === WAVE_CHECKOUT_KIND;
}

export function isWalletTopupRequest(row: Row) {
  return String(row.type) === 'deposit' && String(readMetadata(row).operation_kind ?? '') === WALLET_TOPUP_REQUEST_KIND;
}

/**
 * Returns the confirmed payment backing a purchase, or throws. A payment is valid only for the
 * buyer, the purchase and the amount it was opened for, and it can be used once: a deposit, a wallet
 * debit, a refunded or an already used payment never unlocks anything.
 */
export function requireUsableExternalPayment(readRows: ReadRows, claim: ExternalPaymentClaim): Row {
  const transactions = readRows('payment_transactions');
  const transaction = transactions.find((row) => (
    String(row.id) === claim.transactionId && String(row.user_id) === claim.userId
  ));
  const metadata = transaction ? readMetadata(transaction) : {};
  if (
    !transaction
    || String(transaction.status) !== 'completed'
    || String(transaction.type) !== 'payment'
    || String(metadata.operation_kind ?? '') !== WAVE_CHECKOUT_KIND
    || String(metadata.target_type ?? '') !== claim.targetType
    || String(metadata.target_id ?? '') !== claim.targetId
    || Number(transaction.amount ?? 0) < claim.amount
  ) {
    throw new HttpException('Paiement Wave non confirmé pour cet achat.', HttpStatus.PAYMENT_REQUIRED);
  }

  const refunded = transactions.some((row) => (
    String(row.type) === 'refund' && String(readMetadata(row).refund_for_transaction_id ?? '') === claim.transactionId
  ));
  const used = Boolean(transaction.consumed_at) || PURCHASE_TABLES.some((table) => (
    readRows(table).some((row) => String(row.payment_transaction_id ?? '') === claim.transactionId)
  ));
  if (refunded || used) {
    throw new ConflictException(refunded ? 'Ce paiement a été remboursé.' : 'Ce paiement a déjà été utilisé.');
  }
  return transaction;
}

/** One free trial per account: a new one would replace the paid plan, or extend the trial forever. */
export function assertTrialAvailable(subscriptions: Row[], userId: string) {
  if (subscriptions.some((row) => String(row.user_id) === userId)) {
    throw new ConflictException('L’essai gratuit n’est proposé qu’une fois, avant le premier abonnement.');
  }
}

export function buildConsumedPaymentPatch(claim: ExternalPaymentClaim): Row {
  return {
    consumed_at: new Date().toISOString(),
    consumed_by: `${claim.targetType}:${claim.targetId}`,
  };
}

/** Only money that really came in can go back to a wallet; a deposit already is in the wallet. */
export function assertTransactionRefundable(transaction: Row) {
  if (String(transaction.status) !== 'completed') {
    throw new ConflictException('Cette transaction n’a pas été réglée : rien à rembourser.');
  }
  if (!['payment', 'withdrawal'].includes(String(transaction.type))) {
    throw new ConflictException('Un dépôt est déjà crédité au portefeuille : il ne se rembourse pas.');
  }
}
