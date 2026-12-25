import assert from 'node:assert/strict';
import test from 'node:test';
import { campaignAudience, isCampaignDue } from './campaign-scheduler.service.js';

const now = new Date('2026-12-25T10:00:00Z');
const campaign = (scheduledDate: string | null, status = 'scheduled') => ({ status, scheduledDate });

test('une campagne planifiée part à la date prévue, une seule fois', () => {
  assert.equal(isCampaignDue(campaign('2026-12-25T09:59:00Z'), now), true);
  assert.equal(isCampaignDue(campaign('2026-12-25T10:01:00Z'), now), false);
  assert.equal(isCampaignDue(campaign('2026-12-25T09:59:00Z', 'sent'), now), false);
  assert.equal(isCampaignDue(campaign(null), now), false);
});

test('une échéance vieille de plusieurs jours n’est pas envoyée après coup', () => {
  assert.equal(isCampaignDue(campaign('2026-05-10T02:00'), now), false);
});

test('l’audience enregistrée par libellé est retrouvée', () => {
  assert.equal(campaignAudience('Porteurs de projet'), 'project_holders');
  assert.equal(campaignAudience('all_users'), 'all_users');
  assert.equal(campaignAudience('Inconnue'), null);
});
