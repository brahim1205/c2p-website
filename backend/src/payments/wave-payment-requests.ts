import type { AuthUser } from '../auth/auth.store.js';
import { withId } from '../data/data-app-store.js';
import { prepareInsert } from '../data/data-runtime.js';
import type { Row } from '../data/mock-store.js';
import { buildNotificationDispatchOutboxEvent } from '../notifications/notification-outbox.js';
import { createAppNotificationRow } from '../notifications/notification-payloads.js';
import { isWalletTopupRequest, WALLET_TOPUP_REQUEST_KIND } from './external-payment-proof.js';

/** Pending deposit: it carries the reference to look for, and credits nothing by itself. */
export function buildTopupRequestRow(id: string, userId: string, amount: number): Row {
  return withId(prepareInsert('payment_transactions', {
    id,
    user_id: userId,
    type: 'deposit',
    amount,
    currency: 'XAF',
    method: 'wave',
    status: 'pending',
    description: 'Rechargement du portefeuille C2P via Wave',
    date: new Date().toISOString(),
    reference: `C2P-${id.slice(-10).toUpperCase()}`,
    metadata: { operation_kind: WALLET_TOPUP_REQUEST_KIND },
  }));
}

/** Asks the operators to look for the payment. */
export function buildTopupRequestedEvent(actor: AuthUser, request: Row) {
  const id = String(request.id);
  const amount = Number(request.amount).toLocaleString('fr-FR');
  return buildNotificationDispatchOutboxEvent({
    eventType: 'communications.notification.dispatch',
    aggregateId: id,
    actorId: actor.id,
    idempotencyKey: `wallet.topup.requested:${id}`,
    notifications: [createAppNotificationRow({
      id: `notif-${id}-admin`,
      userId: 'usr-admin',
      title: 'Recharge de portefeuille à vérifier',
      message: `${`${actor.firstName} ${actor.lastName}`.trim()} : ${amount} FCFA par Wave, référence ${String(request.reference)}.`,
      type: 'finance',
      link: '/admin/payments',
      metadata: { transaction_id: id },
    })],
    metadata: { transaction_id: id },
  });
}

/** Where the buyer finishes the purchase once the payment is confirmed. */
function resolveCheckoutLink(targetType: unknown, targetId: unknown) {
  const id = encodeURIComponent(String(targetId ?? ''));
  switch (targetType) {
    case 'formation': return `/paiement?type=formation&course=${id}`;
    case 'abonnement': return `/paiement?type=abonnement&plan=${id}`;
    case 'visibilite': return `/paiement?type=visibilite&product=${id}`;
    case 'prestation': return '/paiement?type=prestation';
    default: return '/dashboard/paiements';
  }
}

/** Tells the user whether their Wave payment was found. */
export function buildPaymentDecisionEvent(actor: AuthUser, payment: Row, confirmed: boolean) {
  const id = String(payment.id);
  const amount = `${Number(payment.amount ?? 0).toLocaleString('fr-FR')} FCFA`;
  const decision = confirmed ? 'confirmed' : 'refused';
  const topup = isWalletTopupRequest(payment);
  const details = (payment.metadata ?? {}) as Row;
  const message = topup
    ? `${amount} ont été ajoutés à votre portefeuille C2P.`
    : `Votre paiement de ${amount} est confirmé. Finalisez votre achat pour l’activer.`;
  return buildNotificationDispatchOutboxEvent({
    eventType: 'communications.notification.dispatch',
    aggregateId: id,
    actorId: actor.id,
    idempotencyKey: `wave.payment.${decision}:${id}`,
    notifications: [createAppNotificationRow({
      id: `notif-${id}-${decision}`,
      userId: String(payment.user_id),
      title: confirmed ? (topup ? 'Portefeuille rechargé' : 'Paiement Wave confirmé') : 'Paiement non validé',
      message: confirmed
        ? message
        : `C2P n’a pas retrouvé le paiement de ${amount} (référence ${String(payment.reference ?? id)}).`,
      type: 'finance',
      link: confirmed && !topup ? resolveCheckoutLink(details.target_type, details.target_id) : '/dashboard/paiements',
      metadata: { transaction_id: id },
    })],
    metadata: { transaction_id: id },
  });
}
