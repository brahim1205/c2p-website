import assert from 'node:assert/strict';
import { it } from 'node:test';
import { withServiceStats } from './provider-service-stats.js';

it('counts real bookings and averages the reviews of each service', () => {
  const [service] = withServiceStats(
    [{ id: 1, title: 'Réparation fuite', bookings: 99, rating: 0 }],
    [
      { service: 'Reparation fuite', status: 'completed' },
      { service: 'Réparation fuite', status: 'pending' },
      { service: 'Réparation fuite', status: 'declined' },
      { service: 'Autre', status: 'completed' },
    ],
    [{ service: 'Réparation fuite', rating: 5 }, { service: 'Réparation fuite', rating: 4 }],
  );
  assert.equal(service.bookings, 2);
  assert.equal(service.rating, 4.5);
});
