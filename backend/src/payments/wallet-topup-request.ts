import type { AuthUser } from '../auth/auth.store.js';
import { withId } from '../data/data-app-store.js';
import { prepareInsert } from '../data/data-runtime.js';
import type { Row } from '../data/mock-store.js';
import { buildNotificationDispatchOutboxEvent } from '../notifications/notification-outbox.js';
import { createAppNotificationRow } from '../notifications/notification-payloads.js';
import { WALLET_TOPUP_REQUEST_KIND } from './external-payment-proof.js';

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

/** Tells the user whether their payment was found. */
export function buildTopupDecisionEvent(actor: AuthUser, request: Row, confirmed: boolean) {
  const amount = Number(request.amount ?? 0).toLocaleString('fr-FR');
  const decision = confirmed ? 'confirmed' : 'refused';
  return buildNotificationDispatchOutboxEvent({
    eventType: 'communications.notification.dispatch',
    aggregateId: String(request.id),
    actorId: actor.id,
    idempotencyKey: `wallet.topup.${decision}:${String(request.id)}`,
    notifications: [createAppNotificationRow({
      id: `notif-${String(request.id)}-${decision}`,
      userId: String(request.user_id),
      title: confirmed ? 'Portefeuille rechargé' : 'Recharge non validée',
      message: confirmed
        ? `${amount} FCFA ont été ajoutés à votre portefeuille C2P.`
        : `C2P n’a pas retrouvé le paiement de ${amount} FCFA (référence ${String(request.reference ?? request.id)}).`,
      type: 'finance',
      link: '/dashboard/paiements',
      metadata: { transaction_id: request.id },
    })],
    metadata: { transaction_id: request.id },
  });
}
