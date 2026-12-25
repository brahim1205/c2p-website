import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import type { ClientDashboardBooking, ClientDashboardOrder, ClientPrestataire } from '@/lib/clientDashboardApi';
import { getRequestErrorMessage } from '@/lib/requestErrors';
import { ClientActionsPanel, ClientDashboardHero } from './ClientDashboardPanels';
import { getActiveOrders, getActiveReservations, isWithinPeriod } from './clientDashboardModel';
import { buildSmartScore, createRequestForm, formatAvailability, matchesProviderQuery } from './prestataires/clientPrestatairesModel';
import { buildBookingSummaryLines, getBookingPriceLabel, getBookingProviderLabel } from './reservations/clientReservationsModel';
import { ReservationCard } from './reservations/ClientReservationCard';

afterEach(cleanup);

const booking = (overrides: Partial<ClientDashboardBooking> = {}) => ({
  id: 1, service: 'Plomberie', status: 'pending', booking_date: '2026-05-14', booking_time: '09:30',
  request_type: 'booking', payment_method: 'wave', price: 25000, address: 'Mermoz', description: 'Fuite', provider_id: null,
  ...overrides,
}) as ClientDashboardBooking;
const order = (id: number, status: ClientDashboardOrder['status'], date = '2026-04-20') =>
  ({ id, status, date, total: 1000, items: [{ id: 1, name: 'Kit', quantity: 1, price: 1000 }], payment_method: 'wallet' }) as unknown as ClientDashboardOrder;
const provider = (overrides: Partial<ClientPrestataire> = {}): ClientPrestataire => ({
  id: 5, name: 'Ibrahima Seck', title: 'Maintenance informatique', avatar: '', service: 'Dépannage PC', services: ['Réseau'],
  location: 'Thiès', rating: 4.6, reviews: 12, pricePerHour: 8000, available: true, availabilityStatus: 'busy',
  nextAvailableAt: null, verified: true, categories: ['Informatique'], experience: '5 ans', distanceKm: 70, paymentMethods: ['orange_money'],
  ...overrides,
});

describe('accueil client', () => {
  it('« À suivre » garde toutes les demandes en cours, quelle que soit leur date', () => {
    const now = new Date('2026-12-24T10:00:00');
    expect(isWithinPeriod('2026-05-17', 'focus', now)).toBe(true);
    expect(isWithinPeriod(undefined, 'focus', now)).toBe(true);
    expect(isWithinPeriod('2026-12-28', 'week', now)).toBe(true);
    expect(isWithinPeriod('2027-01-10', 'week', now)).toBe(false);
    expect(isWithinPeriod('2026-12-02', 'month', now)).toBe(true);
    expect(isWithinPeriod('2026-11-30', 'month', now)).toBe(false);
    expect(isWithinPeriod('pas une date', 'month', now)).toBe(false);
  });

  it('ne retient que les demandes et commandes encore actives', () => {
    const statuses = ['pending', 'confirmed', 'in_progress', 'completed', 'cancelled', 'declined'] as const;
    expect(getActiveReservations(statuses.map((status, id) => booking({ id, status }))).map((item) => item.status)).toEqual(['pending', 'confirmed', 'in_progress']);
    expect(getActiveOrders([order(1, 'delivered'), order(2, 'shipped'), order(3, 'processing'), order(4, 'cancelled')]).map((item) => item.id)).toEqual([2, 3]);
  });

  it('affiche les demandes et commandes en cours, pas les commandes livrées', () => {
    render(
      <MemoryRouter>
        <ClientActionsPanel loading={false} activeReservations={[booking({ service: 'Installation électrique' })]} activeOrders={[order(4903, 'processing')]} />
      </MemoryRouter>,
    );
    expect(screen.getByText('Installation électrique')).toBeTruthy();
    expect(screen.getByText('Commande #4903')).toBeTruthy();
    expect(screen.getByText('1 en cours')).toBeTruthy();
  });

  it('salue le client et signale la période choisie', () => {
    const onPeriodChange = vi.fn();
    render(<ClientDashboardHero period="focus" onPeriodChange={onPeriodChange} />);
    expect(screen.getByRole('heading', { name: /Bonjour, Client/ })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'À suivre' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Ce mois' }));
    expect(onPeriodChange).toHaveBeenCalledWith('month');
  });
});

describe('recherche de prestataires', () => {
  it('trouve un prestataire éloigné qui correspond à la recherche', () => {
    const far = provider();
    expect(matchesProviderQuery(far, 'thies')).toBe(true);
    expect(matchesProviderQuery(far, 'réseau')).toBe(true);
    expect(matchesProviderQuery(far, '')).toBe(true);
    expect(matchesProviderQuery(far, 'plomberie')).toBe(false);
  });

  it('classe d’abord les meilleurs résultats', () => {
    const near = provider({ id: 1, name: 'Awa', title: 'Maintenance informatique', distanceKm: 2 });
    const far = provider({ id: 2, distanceKm: 70 });
    expect(buildSmartScore(near, 'maintenance')).toBeGreaterThan(buildSmartScore(far, 'maintenance'));
    expect(buildSmartScore(provider({ rating: 5, reviews: 30, distanceKm: 1 }), '')).toBeGreaterThan(buildSmartScore(provider({ rating: 3, reviews: 0 }), ''));
  });

  it('pré-remplit la demande avec le service, le tarif et le paiement du prestataire', () => {
    expect(createRequestForm(provider(), 'quote')).toMatchObject({ requestType: 'quote', service: 'Dépannage PC', budget: '8000', paymentMethod: 'orange_money' });
    expect(formatAvailability(provider({ availabilityStatus: 'today' }))).toBe('Disponible aujourd’hui');
    expect(formatAvailability(provider())).toBe('Indisponible');
  });
});

describe('réservations client', () => {
  it('décrit le prestataire, le prix et le récapitulatif', () => {
    expect(getBookingPriceLabel(booking({ price: null }))).toBe('Sur devis');
    expect(getBookingProviderLabel(booking({ requested_provider_name: 'Moussa Fall' }), {})).toBe('Moussa Fall · demande transmise à C2P');
    expect(getBookingProviderLabel(booking(), {})).toBe('Assignation en cours par C2P');
    const lines = buildBookingSummaryLines(booking(), {});
    expect(lines).toContain('Date : 2026-05-14 à 09:30');
    expect(lines).toContain('Paiement : Wave');
  });

  const renderCard = (overrides: Partial<ClientDashboardBooking>, reviewingId: number | null = null) => {
    const handlers = { setReviewingId: vi.fn(), setReviewRating: vi.fn(), setReviewComment: vi.fn(), resetReview: vi.fn(), onCancel: vi.fn(), onDownloadSummary: vi.fn(), onReviewSubmit: vi.fn(), onOpenProblemReport: vi.fn() };
    render(
      <MemoryRouter>
        <ReservationCard booking={booking(overrides)} providers={{ 1: { id: 1, name: 'Moussa Fall' } as never }} reviewingId={reviewingId} reviewRating={0} reviewComment="" {...handlers} />
      </MemoryRouter>,
    );
    return handlers;
  };

  it('propose de noter une prestation terminée une seule fois', () => {
    const handlers = renderCard({ status: 'completed', provider_id: 1 });
    fireEvent.click(screen.getByRole('button', { name: 'Noter' }));
    expect(handlers.setReviewingId).toHaveBeenCalledWith(1);
    cleanup();
    renderCard({ status: 'completed', provider_id: 1, reviewed: true });
    expect(screen.queryByRole('button', { name: 'Noter' })).toBeNull();
    expect(screen.getByText('Avis publié')).toBeTruthy();
  });

  it('rend les étoiles et le commentaire accessibles', () => {
    const handlers = renderCard({ status: 'completed', provider_id: 1 }, 1);
    fireEvent.click(screen.getByRole('button', { name: '4 étoiles' }));
    expect(handlers.setReviewRating).toHaveBeenCalledWith(4);
    expect(screen.getByRole('textbox', { name: 'Votre avis sur Moussa Fall' })).toBeTruthy();
  });

  it('n’offre l’annulation que pour une demande en cours de traitement', () => {
    const handlers = renderCard({ status: 'pending' });
    fireEvent.click(screen.getByRole('button', { name: 'Annuler' }));
    expect(handlers.onCancel).toHaveBeenCalledWith(1);
    cleanup();
    renderCard({ status: 'completed', provider_id: 1 });
    expect(screen.queryByRole('button', { name: 'Annuler' })).toBeNull();
  });
});

describe('messages d’erreur des appels API', () => {
  it('affiche l’explication du serveur quand elle existe', () => {
    expect(getRequestErrorMessage({ message: 'Solde du portefeuille insuffisant pour cette demande.', status: 402 }, 'Erreur')).toBe('Solde du portefeuille insuffisant pour cette demande.');
    expect(getRequestErrorMessage(new Error('Réseau'), 'Erreur')).toBe('Réseau');
    expect(getRequestErrorMessage(null, 'Erreur')).toBe('Erreur');
  });
});
