import { BadRequestException, ForbiddenException, HttpException, HttpStatus } from '@nestjs/common';
import { createHash } from 'node:crypto';
import type { AuthUser } from '../auth/auth.store.js';
import type { Row } from '../data/mock-store.js';
import {
  appendAppRows,
  collectRowsByIds,
  listAppRows,
  mergeRowsToPersist,
  patchAppRows,
} from '../data/data-app-store.js';
import {
  buildConsumedPaymentPatch,
  requireUsableExternalPayment,
  type ExternalPaymentClaim,
} from './external-payment-proof.js';

export function cloneValue<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export function getWalletRow(userId: string) {
  return listAppRows('wallet_accounts').find((row) => String(row.user_id) === String(userId)) ?? null;
}

export function getLatestSubscription(userId: string) {
  return [...listAppRows('user_subscriptions')]
    .filter((row) => String(row.user_id) === String(userId))
    .sort((left, right) => (
      Date.parse(String(right.updated_at ?? right.created_at ?? ''))
      - Date.parse(String(left.updated_at ?? left.created_at ?? ''))
    ))
    .find((row) => String(row.status) !== 'cancelled') ?? null;
}

export function assertMonetizedRole(actor: AuthUser) {
  if (!new Set(['prestataire', 'formateur', 'porteur', 'partenaire']).has(actor.role)) {
    throw new ForbiddenException('Ce role ne peut pas utiliser cette commande.');
  }
}

export function assertPrestataireRole(actor: AuthUser) {
  if (actor.role !== 'prestataire') {
    throw new ForbiddenException('Seuls les prestataires peuvent acheter un billet SenPresta.');
  }
}

/** Visibility products are sold on top of an active provider subscription. */
export function requireVisibilityPurchase(actor: AuthUser, productId: string) {
  assertPrestataireRole(actor);
  const provider = listAppRows('providers').find((row) => String(row.user_id ?? '') === String(actor.id));
  if (!provider) {
    throw new BadRequestException('Profil prestataire introuvable.');
  }
  const subscription = getLatestSubscription(actor.id);
  if (!subscription || String(subscription.role ?? '') !== 'prestataire' || String(subscription.status ?? '') !== 'active') {
    throw new BadRequestException('Un abonnement SenPresta complet est requis avant d acheter un billet de visibilite.');
  }
  const product = listAppRows('provider_visibility_products').find((row) => (
    String(row.id) === String(productId)
    && Boolean(row.active ?? true)
    && String(row.role ?? 'prestataire') === 'prestataire'
  ));
  if (!product) {
    throw new BadRequestException('Billet SenPresta introuvable.');
  }
  return { provider, subscription, product };
}

/** Refuses to open a payment for something the buyer could not activate afterwards. */
export function assertWaveTargetAvailable(actor: AuthUser, targetType: string, targetId: string) {
  if (targetType === 'visibilite') {
    requireVisibilityPurchase(actor, targetId);
  }
  if (targetType === 'abonnement') {
    assertMonetizedRole(actor);
    const plan = listAppRows('subscription_plans').find((row) => String(row.id) === targetId && Boolean(row.active ?? true));
    if (!plan || String(plan.role) !== String(actor.role)) {
      throw new BadRequestException('Ce plan n’est pas disponible pour votre compte.');
    }
  }
}

export function commandScopedId(prefix: string, actorId: string, requestId: string) {
  const hash = createHash('sha256')
    .update(`${prefix}:${actorId}:${requestId}`)
    .digest('hex')
    .slice(0, 24);
  return `${prefix}-${hash}`;
}

export function trimPayoutMethod(value: unknown) {
  const method = String(value ?? '').trim();
  return method.length > 0 ? method : 'wallet';
}

export function createProviderVisibilityContext() {
  return {
    store: {
      providers: listAppRows('providers'),
      provider_visibility_passes: listAppRows('provider_visibility_passes'),
      provider_visibility_products: listAppRows('provider_visibility_products'),
      provider_visibility_orders: listAppRows('provider_visibility_orders'),
      subscription_plans: listAppRows('subscription_plans'),
    },
    findRow: (table: string, rowId: unknown) => listAppRows(table).find((row) => String(row.id) === String(rowId)),
    appendAppRows,
    patchAppRows,
    mergeRowsToPersist,
    collectRowsByIds,
  };
}

/**
 * Uses a confirmed external payment for one purchase and queues it for saving with that purchase.
 * No await sits between the check and the mark, so two purchases cannot share the same payment.
 */
export function consumeExternalPayment(claim: ExternalPaymentClaim, rowsToPersist: Record<string, Row[]>): Row {
  requireUsableExternalPayment(listAppRows, claim);
  patchAppRows('payment_transactions', (row) => String(row.id) === claim.transactionId, buildConsumedPaymentPatch(claim));
  const rows = collectRowsByIds('payment_transactions', [claim.transactionId]);
  mergeRowsToPersist(rowsToPersist, 'payment_transactions', rows);
  return rows[0]!;
}

/** Outside the wallet, nothing is activated without a confirmed payment. */
export function requireConfirmedPayment(
  claim: Omit<ExternalPaymentClaim, 'transactionId'> & { transactionId?: string },
  rowsToPersist: Record<string, Row[]>,
) {
  if (!claim.transactionId) {
    throw new HttpException(
      'Paiement requis : payez avec votre portefeuille C2P, ou avec Wave puis attendez la confirmation.',
      HttpStatus.PAYMENT_REQUIRED,
    );
  }
  return consumeExternalPayment({ ...claim, transactionId: claim.transactionId }, rowsToPersist);
}
