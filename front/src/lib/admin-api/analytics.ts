import { apiRequest } from '../api';
import { fetchUsers } from '../accountApi';
import { fetchAdminTransactions } from '../adminFinanceApi';
import { formatShortCurrency } from '../formatters';

export interface AdminAnalyticsSnapshot {
  stats: { label: string; value: string; change: string; icon: string; color: string }[];
  moduleStats: { name: string; users: number; revenue: string; growth: string; icon: string; color: string }[];
  topPrestataires: { name: string; profession: string; rating: number; services: number; revenue: string; avatar: string }[];
}

type Row = Record<string, unknown>;

interface AdminAnalyticsData {
  bookings: Row[];
  enrollments: Row[];
  providers: Row[];
}

export interface AnalyticsSource extends AdminAnalyticsData {
  users: Row[];
  transactions: Row[];
}

const DAY = 24 * 60 * 60 * 1000;
const sum = (rows: Row[], field: string) => rows.reduce((total, row) => total + Math.abs(Number(row[field] || 0)), 0);
const distinct = (rows: Row[], field: string) => new Set(rows.map((row) => String(row[field] ?? '')).filter(Boolean)).size;

/** Change against the previous period of the same length; no percentage is invented without a base. */
export function periodChange(current: number, previous: number) {
  if (previous === 0) return current > 0 ? 'Nouveau' : 'Stable';
  const change = Math.round(((current - previous) / previous) * 100);
  return change === 0 ? 'Stable' : `${change > 0 ? '+' : '−'}${Math.abs(change)} %`;
}

export function buildAdminAnalytics(source: AnalyticsSource, days: number, now = Date.now()): AdminAnalyticsSnapshot {
  const between = (rows: Row[], field: string, from: number, to: number) => rows.filter((row) => {
    const time = new Date(String(row[field] ?? '')).getTime();
    return time > now - from * DAY && time <= now - to * DAY;
  });
  const split = (rows: Row[], field: string) => [between(rows, field, days, 0), between(rows, field, days * 2, days)] as const;

  const payments = source.transactions.filter((row) => row.status === 'completed' && row.type === 'payment');
  const bookings = source.bookings.filter((row) => !['cancelled', 'declined'].includes(String(row.status)));
  const about = (row: Row, target: string, words: RegExp) => row.target_type === target || words.test(String(row.description ?? ''));

  const [paid, paidBefore] = split(payments, 'date');
  const [booked, bookedBefore] = split(bookings, 'created_at');
  const [enrolled, enrolledBefore] = split(source.enrollments, 'enrolled_at');
  const [joined, joinedBefore] = split(source.users, 'createdAt');
  const isProjectUser = (row: Row) => row.role === 'porteur' || row.role === 'partenaire';
  const learning = paid.filter((row) => about(row, 'formation', /formation|inscription/i));
  const projects = paid.filter((row) => about(row, 'projet', /projet|dossier|financement|souscription/i));

  const rated = source.providers.filter((row) => Number(row.rating) > 0);
  const satisfaction = rated.length ? sum(rated, 'rating') / rated.length : 0;

  return {
    stats: [
      { label: 'Utilisateurs actifs', value: source.users.filter((row) => row.status === 'active').length.toLocaleString('fr-FR'), change: periodChange(joined.length, joinedBefore.length), icon: 'ri-user-line', color: 'bg-teal-500' },
      { label: 'Volume des paiements', value: formatShortCurrency(sum(paid, 'amount')), change: periodChange(sum(paid, 'amount'), sum(paidBefore, 'amount')), icon: 'ri-money-dollar-circle-line', color: 'bg-green-500' },
      { label: 'Paiements réussis', value: paid.length.toLocaleString('fr-FR'), change: periodChange(paid.length, paidBefore.length), icon: 'ri-exchange-line', color: 'bg-[#5fa6f3]' },
      { label: 'Note moyenne des prestataires', value: satisfaction ? `${satisfaction.toFixed(1).replace('.', ',')}/5` : 'Aucun avis', change: '', icon: 'ri-star-line', color: 'bg-yellow-500' },
    ],
    moduleStats: [
      { name: 'AlloPresta', users: distinct(booked, 'client_id'), revenue: `${sum(booked, 'price').toLocaleString('fr-FR')} FCFA`, growth: periodChange(booked.length, bookedBefore.length), color: 'bg-[#5fa6f3]', icon: 'ri-tools-line' },
      { name: 'Espace Numérique', users: distinct(enrolled, 'student_id'), revenue: `${sum(learning, 'amount').toLocaleString('fr-FR')} FCFA`, growth: periodChange(enrolled.length, enrolledBefore.length), color: 'bg-teal-600', icon: 'ri-graduation-cap-line' },
      { name: 'ProjectCenter', users: source.users.filter(isProjectUser).length, revenue: `${sum(projects, 'amount').toLocaleString('fr-FR')} FCFA`, growth: periodChange(joined.filter(isProjectUser).length, joinedBefore.filter(isProjectUser).length), color: 'bg-green-500', icon: 'ri-lightbulb-line' },
    ],
    topPrestataires: source.providers
      .map((provider) => ({
        name: String(provider.name || ''),
        profession: String(provider.title || provider.category || ''),
        rating: Number(provider.rating || 0),
        services: Number(provider.completed_jobs || 0),
        revenue: `${sum(source.bookings.filter((row) => row.status === 'completed' && String(row.provider_id) === String(provider.id)), 'price').toLocaleString('fr-FR')} FCFA`,
        avatar: String(provider.image || ''),
      }))
      .sort((left, right) => right.rating - left.rating)
      .slice(0, 5),
  };
}

export async function fetchAdminAnalytics(days = 365) {
  const [users, transactions, data] = await Promise.all([
    fetchUsers(),
    fetchAdminTransactions(),
    apiRequest<AdminAnalyticsData>('/admin/analytics-data'),
  ]);
  return buildAdminAnalytics({ ...data, users: users as unknown as Row[], transactions: transactions as unknown as Row[] }, days);
}
