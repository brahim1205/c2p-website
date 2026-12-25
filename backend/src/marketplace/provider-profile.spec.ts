import assert from 'node:assert/strict';
import test from 'node:test';
import { appendAppRows, store } from '../data/data-app-store.js';
import { applyAccreditationDecision, buildAccreditationRow, isProviderListed, providerRowForUser, syncProviderProfile } from './provider-profile.js';

const user = { id: 'usr-nouveau-presta', firstName: 'Awa', lastName: 'Sow' };

test('un nouveau compte prestataire reçoit une fiche, une seule fois', () => {
  const [created] = syncProviderProfile(user);
  assert.equal(created.name, 'Awa Sow');
  assert.equal(created.verified, false);
  assert.deepEqual(syncProviderProfile(user), []);
  assert.equal((store.providers ?? []).filter((row) => row.user_id === user.id).length, 1);
});

test('la fiche suit « Mon profil », sans toucher aux fiches tenues par C2P', () => {
  const [updated] = syncProviderProfile({ ...user, publicTitle: 'Couturière', location: 'Thiès' });
  assert.equal(updated.title, 'Couturière');
  assert.equal(updated.city, 'Thiès');
  appendAppRows('providers', [{ id: 9001, user_id: 'usr-tenu-par-c2p', name: 'Fiche C2P' }]);
  assert.deepEqual(syncProviderProfile({ id: 'usr-tenu-par-c2p', firstName: 'Autre', lastName: 'Nom' }), []);
});

test('elle n’est publique qu’avec un service ou la vérification de C2P', () => {
  const provider = providerRowForUser(user.id)!;
  assert.equal(isProviderListed(provider), false);
  const decision = applyAccreditationDecision({ ...buildAccreditationRow(provider, user, { id: 'req-1' }), status: 'approved' }, 'usr-admin');
  assert.equal(decision.rows.providers?.[0].verified, true);
  assert.equal(isProviderListed(providerRowForUser(user.id)!), true);
});
