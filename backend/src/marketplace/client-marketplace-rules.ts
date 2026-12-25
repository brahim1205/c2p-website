import { BadRequestException, ConflictException } from '@nestjs/common';
import type { Row } from '../data/mock-store.js';

/** What a client may do on their bookings, orders and reviews (shared by the marketplace service and its tests). */

/** A star rating: a whole number from 1 to 5 (the UI only offers stars, anything else is forged). */
export function normalizeReviewRating(value: unknown) {
  const rating = Number(value);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new BadRequestException('La note doit être comprise entre 1 et 5.');
  }
  return rating;
}

/** A booking can be reviewed once, after the service is done and by a provider who was assigned. */
export function assertBookingReviewable(booking: Row, existingReviews: Row[], clientId: string) {
  if (String(booking.status) !== 'completed') {
    throw new BadRequestException('Vous pourrez noter la prestation une fois terminée.');
  }
  if (booking.provider_id == null || booking.provider_id === '') {
    throw new BadRequestException('Aucun prestataire assigné sur cette prestation.');
  }
  const already = existingReviews.some((review) =>
    String(review.booking_id ?? '') === String(booking.id) && String(review.client_id) === String(clientId));
  if (already) {
    throw new ConflictException('Vous avez déjà noté cette prestation.');
  }
}

export const CANCELLABLE_BOOKING_STATUSES = new Set(['pending', 'confirmed']);

/** Only a request still being handled can be cancelled: a finished or closed one keeps its history. */
export function assertBookingCancellable(booking: Row) {
  if (!CANCELLABLE_BOOKING_STATUSES.has(String(booking.status))) {
    throw new ConflictException('Cette réservation ne peut plus être annulée.');
  }
}

/** Bookings the client has already reviewed (used to hide the "Noter" button). */
export function withReviewFlags(bookings: Row[], reviews: Row[], clientId: string) {
  const reviewed = new Set(reviews
    .filter((review) => String(review.client_id) === String(clientId) && review.booking_id != null)
    .map((review) => String(review.booking_id)));
  return bookings.map((booking) => ({ ...booking, reviewed: reviewed.has(String(booking.id)) }));
}

const PROVIDER_BOOKING_TRANSITIONS: Record<string, string[]> = {
  confirmed: ['in_progress', 'declined'],
  in_progress: ['completed'],
};

/** A provider starts, refuses or finishes a mission C2P has assigned; nothing else. */
export function assertProviderBookingTransition(booking: Row, nextStatus: string) {
  if (!(PROVIDER_BOOKING_TRANSITIONS[String(booking.status)] ?? []).includes(nextStatus)) {
    throw new ConflictException('Ce changement n’est pas possible pour cette mission.');
  }
}

/** What the client reads when the provider moves the mission forward. */
export const PROVIDER_BOOKING_NOTICES: Record<string, { title: string; message: string }> = {
  in_progress: { title: 'Mission démarrée', message: 'Le prestataire a commencé votre mission' },
  completed: { title: 'Mission terminée', message: 'Le prestataire a terminé votre mission. C2P contrôle la prestation avant de libérer le paiement' },
  declined: { title: 'Mission refusée', message: 'Le prestataire n’est pas disponible pour votre mission. Toute somme bloquée vous est rendue' },
};

const CLIENT_CANCELLABLE_ORDER_STATUSES = new Set(['pending_payment', 'processing']);

/**
 * The only change a client makes on an order is cancelling it before it ships; delivery and the
 * other steps are set by the seller / C2P (a client used to be able to send any status).
 */
export function assertClientOrderTransition(order: Row, nextStatus: string) {
  if (nextStatus !== 'cancelled') {
    throw new BadRequestException('Vous pouvez seulement annuler une commande.');
  }
  if (!CLIENT_CANCELLABLE_ORDER_STATUSES.has(String(order.status))) {
    throw new ConflictException('Cette commande ne peut plus être annulée.');
  }
}
