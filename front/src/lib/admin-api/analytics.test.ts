import { describe, expect, it } from 'vitest';
import { buildAdminAnalytics, periodChange } from './analytics';

const now = Date.parse('2026-12-25T00:00:00Z');
const empty = { bookings: [], enrollments: [], providers: [], users: [], transactions: [] };

describe('statistiques admin', () => {
  it('compare à la période précédente sans inventer de pourcentage', () => {
    expect(periodChange(0, 0)).toBe('Stable');
    expect(periodChange(3, 0)).toBe('Nouveau');
    expect(periodChange(15, 10)).toBe('+50 %');
    expect(periodChange(5, 10)).toBe('−50 %');
  });

  it('ne compte que les paiements réussis de la période choisie', () => {
    const payment = (date: string, status = 'completed', type = 'payment') => ({ date, status, type, amount: 1000, description: 'Inscription formation' });
    const transactions = [payment('2026-12-24T10:00:00Z'), payment('2026-12-15T10:00:00Z'), payment('2026-12-24T10:00:00Z', 'failed'), payment('2026-12-24T10:00:00Z', 'completed', 'deposit')];
    const week = buildAdminAnalytics({ ...empty, transactions }, 7, now);
    expect(week.stats[2]).toMatchObject({ value: '1', change: 'Stable' });
    expect(buildAdminAnalytics({ ...empty, transactions }, 30, now).stats[2].value).toBe('2');
  });

  it('affiche le montant réel des missions terminées d’un prestataire', () => {
    const bookings = [{ provider_id: 1, status: 'completed', price: 5000 }, { provider_id: 1, status: 'pending', price: 9000 }];
    const result = buildAdminAnalytics({ ...empty, bookings, providers: [{ id: 1, name: 'Moussa', rating: 0 }] }, 30, now);
    expect(result.topPrestataires[0].revenue).toBe('5\u202f000 FCFA'.replace('\u202f', (5000).toLocaleString('fr-FR')[1]));
    expect(result.stats[3].value).toBe('Aucun avis');
  });
});
