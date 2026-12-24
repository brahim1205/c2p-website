import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  assertBookingCancellable,
  assertBookingReviewable,
  assertClientOrderTransition,
  normalizeReviewRating,
  withReviewFlags,
} from './client-marketplace-rules.js';

describe('normalizeReviewRating', () => {
  it('accepts whole stars from 1 to 5 only', () => {
    assert.equal(normalizeReviewRating(5), 5);
    assert.equal(normalizeReviewRating('3'), 3);
    for (const forged of [0, 6, 9, 4.5, -1, 'abc', null, undefined]) {
      assert.throws(() => normalizeReviewRating(forged), /entre 1 et 5/, String(forged));
    }
  });
});

describe('assertBookingReviewable', () => {
  const completed = { id: 2203, status: 'completed', provider_id: 1 };

  it('allows one review per finished mission', () => {
    assert.doesNotThrow(() => assertBookingReviewable(completed, [], 'usr-client'));
    assert.doesNotThrow(() => assertBookingReviewable(completed, [{ booking_id: 2203, client_id: 'someone-else' }], 'usr-client'));
    assert.throws(() => assertBookingReviewable(completed, [{ booking_id: '2203', client_id: 'usr-client' }], 'usr-client'), /deja note/);
  });

  it('refuses a mission not finished or without provider', () => {
    assert.throws(() => assertBookingReviewable({ ...completed, status: 'pending' }, [], 'usr-client'), /terminee/);
    assert.throws(() => assertBookingReviewable({ ...completed, provider_id: null }, [], 'usr-client'), /prestataire/);
  });
});

describe('assertBookingCancellable', () => {
  it('only cancels a request still being handled', () => {
    assert.doesNotThrow(() => assertBookingCancellable({ status: 'pending' }));
    assert.doesNotThrow(() => assertBookingCancellable({ status: 'confirmed' }));
    for (const status of ['in_progress', 'completed', 'cancelled', 'declined']) {
      assert.throws(() => assertBookingCancellable({ status }), /ne peut plus/, status);
    }
  });
});

describe('assertClientOrderTransition', () => {
  it('lets the client cancel before shipping and nothing else', () => {
    assert.doesNotThrow(() => assertClientOrderTransition({ status: 'processing' }, 'cancelled'));
    assert.doesNotThrow(() => assertClientOrderTransition({ status: 'pending_payment' }, 'cancelled'));
    assert.throws(() => assertClientOrderTransition({ status: 'shipped' }, 'cancelled'), /ne peut plus/);
    assert.throws(() => assertClientOrderTransition({ status: 'shipped' }, 'delivered'), /seulement annuler/);
  });
});

describe('withReviewFlags', () => {
  it('marks the bookings this client already reviewed', () => {
    const flagged = withReviewFlags(
      [{ id: 1 }, { id: 2 }, { id: 3 }],
      [{ booking_id: 1, client_id: 'usr-client' }, { booking_id: 2, client_id: 'other' }, { client_id: 'usr-client' }],
      'usr-client',
    );
    assert.deepEqual(flagged.map((booking) => booking.reviewed), [true, false, false]);
  });
});
