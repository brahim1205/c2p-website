import { afterEach, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { store } from '../data/data-app-store.js';
import { findUserByEmail, findUserById, listUsers } from './auth.store.js';

const realAccount = {
  id: 'usr-real-learner',
  email: 'Awa.Ndiaye@Exemple.sn',
  firstName: 'Awa',
  lastName: 'Ndiaye',
  role: 'apprenant',
  status: 'active',
  passwordHash: 'hash-secret',
  backupCodes: [],
  is2FAEnabled: false,
  createdAt: '2026-12-24',
};

describe('auth store user lookups', () => {
  afterEach(() => {
    delete store.auth_users;
  });

  it('only knows the demo accounts without a database', () => {
    delete store.auth_users;
    assert.equal(findUserByEmail('awa.ndiaye@exemple.sn'), undefined);
    assert.ok(listUsers().length > 0);
  });

  it('finds accounts created in the database (auth_users), case-insensitively', () => {
    store.auth_users = [realAccount];
    assert.equal(findUserByEmail('awa.ndiaye@exemple.sn')?.id, 'usr-real-learner');
    assert.equal(findUserById('usr-real-learner')?.firstName, 'Awa');
    const listed = listUsers().find((user) => user.id === 'usr-real-learner');
    assert.equal(listed?.email, 'Awa.Ndiaye@Exemple.sn');
    assert.equal((listed as unknown as Record<string, unknown> | undefined)?.passwordHash, undefined, 'listUsers must not expose password hashes');
  });

  it('lets the database version of an account win over the demo copy', () => {
    const demo = listUsers()[0];
    store.auth_users = [{ ...realAccount, id: demo.id, email: demo.email, firstName: 'Renamed' }];
    assert.equal(findUserById(demo.id)?.firstName, 'Renamed');
    assert.equal(listUsers().filter((user) => user.id === demo.id).length, 1);
  });
});
