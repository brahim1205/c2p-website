import { findUserById, type AuthUser } from '../auth/auth.store.js';
import { appendAppRows, clone, findRow, patchAppRows, store, withId } from '../data/data-app-store.js';
import { syncProviderStateFromSubscription } from '../data/data-provider-visibility.js';
import { prepareInsert } from '../data/data-runtime.js';
import type { Row } from '../data/mock-store.js';
import { createAppNotificationRow } from '../notifications/notification-payloads.js';

type ProviderUser = Pick<AuthUser, 'id' | 'firstName' | 'lastName'> & Partial<AuthUser>;

/** Marks the profiles opened by an account, as opposed to the ones C2P created itself. */
const ACCOUNT_ORIGIN = 'account';

export function providerRowForUser(userId: unknown): Row | null {
  return (store.providers ?? []).find((row) => String(row.user_id) === String(userId)) ?? null;
}

/** What the provider fills in "Mon profil", as shown on the marketplace. */
export function providerIdentity(user: ProviderUser): Row {
  const name = `${user.firstName ?? ''} ${user.lastName ?? ''}`.trim() || 'Prestataire C2P';
  const location = user.location?.trim() || 'Dakar';
  return {
    name,
    public_alias: `${user.firstName?.trim() || 'Prestataire'} ${(user.lastName ?? '').trim().slice(0, 1).toUpperCase()}`.trim(),
    title: user.publicTitle?.trim() || user.skills?.[0] || 'Prestataire de services',
    bio: user.bio?.trim() || '',
    city: location.split(/[-,]/)[0].trim(),
    location,
    image: user.avatar || '',
    services: user.skills ?? [],
    languages: user.languages?.length ? user.languages : ['Français'],
  };
}

/**
 * Every provider account owns a marketplace profile: without it, no service can be published
 * and no mission assigned. Created on first use, then kept in line with "Mon profil".
 * Returns the rows to save, or an empty array when nothing changed.
 */
export function syncProviderProfile(user: ProviderUser): Row[] {
  const identity = providerIdentity(user);
  const existing = providerRowForUser(user.id);
  if (existing) {
    if (existing.profile_origin !== ACCOUNT_ORIGIN) return [];
    const changed = Object.keys(identity).some((key) => JSON.stringify(existing[key]) !== JSON.stringify(identity[key]));
    if (!changed) return [];
    return patchAppRows('providers', (row) => String(row.id) === String(existing.id), { ...identity, updated_at: new Date().toISOString() });
  }

  const created = withId(prepareInsert('providers', {
    ...identity,
    user_id: user.id,
    profile_origin: ACCOUNT_ORIGIN,
    category: 'services',
    rating: 0,
    reviews: 0,
    reviews_count: 0,
    price_per_hour: 0,
    completed_jobs: 0,
    verified: false,
    identity_mode: 'alias_only',
    visibility_tier: 'standard',
    operations_managed: true,
    alerts_enabled: false,
    availability_status: 'today',
    payment_methods: ['wave', 'wallet'],
    created_at: new Date().toISOString(),
  }));
  appendAppRows('providers', [created]);
  const subscription = (store.user_subscriptions ?? []).find((row) => String(row.user_id) === String(user.id) && row.role === 'prestataire' && row.status === 'active');
  if (subscription) {
    syncProviderStateFromSubscription(subscription, {}, {
      store,
      findRow,
      appendAppRows,
      patchAppRows,
      mergeRowsToPersist: () => undefined,
      collectRowsByIds: () => [],
    });
  }
  return [providerRowForUser(user.id) ?? created];
}

/** A profile opened by an account appears once it offers something or once C2P has verified it. */
export function isProviderListed(provider: Row) {
  if (provider.profile_origin !== ACCOUNT_ORIGIN || provider.verified) return true;
  return (store.provider_services ?? []).some((service) => String(service.provider_id) === String(provider.id) && ['active', 'published', 'approved'].includes(String(service.status)));
}

/** The request lands in the admin accreditation list, where C2P approves or rejects it. */
export function buildAccreditationRow(provider: Row, user: ProviderUser, request: Row): Row {
  return withId(prepareInsert('admin_accreditations', {
    provider_id: provider.id,
    user_id: user.id,
    verification_request_id: request.id,
    name: provider.name,
    profession: provider.title,
    experience: Number(provider.completed_jobs ?? 0) > 1 ? `${Number(provider.completed_jobs)} missions réalisées` : 'Nouveau prestataire',
    status: 'pending',
    date: new Date().toISOString().slice(0, 10),
    documents: (user.certifications ?? []).map((item) => String((item as { title?: string; name?: string }).title ?? (item as { name?: string }).name ?? '')).filter(Boolean),
    avatar: provider.image || '',
    notes: request.note || 'Demande de vérification envoyée depuis l’espace prestataire.',
  }));
}

/** Applies the admin decision to the profile, to the request and to the provider's notifications. */
export function applyAccreditationDecision(accreditation: Row, adminId: string | null) {
  const status = String(accreditation.status);
  if (!['approved', 'rejected'].includes(status)) return { rows: {}, before: {} };
  const now = new Date().toISOString();
  const rows: Record<string, Row[]> = {};
  const before: Record<string, Row[]> = {};
  const provider = (accreditation.user_id ? providerRowForUser(accreditation.user_id) : null) ?? findRow('providers', accreditation.provider_id);

  if (provider && status === 'approved' && !provider.verified) {
    before.providers = [clone(provider)];
    rows.providers = patchAppRows('providers', (row) => String(row.id) === String(provider.id), {
      verified: true, public_profile_level: 'verified', identity_mode: 'full_profile', verified_badge_enabled: true, updated_at: now,
    });
  }

  const request = (store.provider_verification_requests ?? []).find((row) => String(row.id) === String(accreditation.verification_request_id ?? ''));
  if (request) {
    before.provider_verification_requests = [clone(request)];
    rows.provider_verification_requests = patchAppRows('provider_verification_requests', (row) => String(row.id) === String(request.id), {
      status, reviewed_at: now, reviewed_by: adminId, admin_notes: accreditation.reject_reason || null,
    });
  }

  if (accreditation.user_id && findUserById(String(accreditation.user_id))) {
    rows.notifications = appendAppRows('notifications', [createAppNotificationRow({
      userId: String(accreditation.user_id),
      title: status === 'approved' ? 'Profil vérifié par C2P' : 'Vérification refusée',
      message: status === 'approved'
        ? 'Votre accréditation est validée. Le badge « Vérifié » apparaît sur votre profil public.'
        : `Votre demande n’a pas été retenue : ${String(accreditation.reject_reason || 'dossier incomplet')}.`,
      type: 'accreditation',
      link: '/dashboard/prestataire',
    })]);
  }
  return { rows, before };
}
