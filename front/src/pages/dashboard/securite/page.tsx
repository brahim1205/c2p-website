import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import DashboardLayout from '../components/DashboardLayout';
import Breadcrumb from '@/components/base/Breadcrumb';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import {
  changeAccountPassword,
  fetchSecurity,
  revokeAccountSession,
  revokeOtherAccountSessions,
  type AuditLogEntry,
  type SecuritySession,
} from '@/lib/accountApi';
import { formatDateTime, plural } from '@/lib/formatters';
import { queryKeys } from '@/lib/queryKeys';

export default function SecurityPage() {
  const queryClient = useQueryClient();
  const { user, updateUser } = useAuth();
  const { success, error } = useToast();
  const [passwordForm, setPasswordForm] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  const securityQueryKey = queryKeys.account.security(user?.id);
  const securityQuery = useQuery({
    queryKey: securityQueryKey,
    queryFn: () => fetchSecurity(user!.id),
    enabled: Boolean(user?.id),
  });

  useEffect(() => {
    if (securityQuery.data) {
      updateUser({ is2FAEnabled: false });
    }
  }, [securityQuery.data, updateUser]);

  useEffect(() => {
    if (securityQuery.isError) {
      console.error(securityQuery.error);
      error('Erreur', 'Impossible de charger les informations de sécurité.');
    }
  }, [error, securityQuery.error, securityQuery.isError]);

  const loading = securityQuery.isLoading;
  const sessions: SecuritySession[] = useMemo(() => securityQuery.data?.sessions ?? [], [securityQuery.data?.sessions]);
  const auditLogs: AuditLogEntry[] = useMemo(() => securityQuery.data?.auditLogs ?? [], [securityQuery.data?.auditLogs]);

  const currentSession = useMemo(() => sessions.find((session) => session.current), [sessions]);
  const otherSessions = useMemo(() => sessions.filter((session) => !session.current), [sessions]);

  const handlePasswordChange = async () => {
    if (!user?.id) return;
    if (!passwordForm.currentPassword || !passwordForm.newPassword || !passwordForm.confirmPassword) {
      error('Champs incomplets', 'Renseignez tous les champs.');
      return;
    }
    if (passwordForm.newPassword !== passwordForm.confirmPassword) {
      error('Confirmation invalide', 'Les nouveaux mots de passe ne correspondent pas.');
      return;
    }

    try {
      await changeAccountPassword(user.id, passwordForm.currentPassword, passwordForm.newPassword);
      setPasswordForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
      success('Mot de passe mis à jour', 'Le mot de passe du compte a été modifié.');
      await queryClient.invalidateQueries({ queryKey: securityQueryKey });
    } catch (err) {
      console.error(err);
      error('Erreur', err instanceof Error ? err.message : 'Le mot de passe n’a pas pu être modifié.');
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    if (!user?.id) return;
    try {
      await revokeAccountSession(user.id, sessionId);
      success('Session révoquée', 'La session a été déconnectée.');
      await queryClient.invalidateQueries({ queryKey: securityQueryKey });
    } catch (err) {
      console.error(err);
      error('Erreur', 'Impossible de révoquer la session.');
    }
  };

  const handleRevokeOthers = async () => {
    if (!user?.id) return;
    try {
      const payload = await revokeOtherAccountSessions(user.id);
      success('Sessions nettoyées', `${plural(payload.removed, 'session(s) secondaire(s) révoquée(s)')}.`);
      await queryClient.invalidateQueries({ queryKey: securityQueryKey });
    } catch (err) {
      console.error(err);
      error('Erreur', 'Impossible de révoquer les autres sessions.');
    }
  };

  return (
    <DashboardLayout>
      <div className="max-w-7xl mx-auto">
        <Breadcrumb items={[{ label: 'Dashboard', path: '/dashboard' }, { label: 'Sécurité' }]} />

        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Sécurité du compte</h1>
          <p className="text-gray-600">Mot de passe, réinitialisation sécurisée, sessions actives et journal d’accès.</p>
        </div>

        <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr]">
          <div className="space-y-6">
            <section className="bg-white border border-gray-200 rounded-2xl p-6">
              <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
                <div>
                  <h2 className="text-xl font-semibold text-gray-900">Réinitialisation sécurisée</h2>
                  <p className="text-sm text-gray-600 mt-1">
                    En cas d’oubli du mot de passe, un code SMS est désormais demandé avant toute réinitialisation.
                  </p>
                </div>
                <span className="inline-flex items-center rounded-full bg-[#5fa6f3]/10 px-3 py-1.5 text-xs font-semibold text-[#27346b] border border-[#5fa6f3]/20">
                  Vérification SMS active
                </span>
              </div>
            </section>

            <section className="bg-white border border-gray-200 rounded-2xl p-6">
              <h2 className="text-xl font-semibold text-gray-900">Changer le mot de passe</h2>
              <div className="grid gap-4 mt-5 md:grid-cols-2">
                <div className="md:col-span-2">
                  <label className="block text-sm font-medium text-gray-700 mb-1">Mot de passe actuel</label>
                  <input aria-label="Mot de passe actuel"
                    type="password"
                    value={passwordForm.currentPassword}
                    onChange={(e) => setPasswordForm((prev) => ({ ...prev, currentPassword: e.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm focus:border-[#5fa6f3] focus:outline-hidden focus:ring-2 focus:ring-[#5fa6f3]/20"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Nouveau mot de passe</label>
                  <input aria-label="Nouveau mot de passe"
                    type="password"
                    value={passwordForm.newPassword}
                    onChange={(e) => setPasswordForm((prev) => ({ ...prev, newPassword: e.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm focus:border-[#5fa6f3] focus:outline-hidden focus:ring-2 focus:ring-[#5fa6f3]/20"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Confirmer le mot de passe</label>
                  <input aria-label="Confirmer le mot de passe"
                    type="password"
                    value={passwordForm.confirmPassword}
                    onChange={(e) => setPasswordForm((prev) => ({ ...prev, confirmPassword: e.target.value }))}
                    className="w-full rounded-lg border border-gray-300 px-4 py-3 text-sm focus:border-[#5fa6f3] focus:outline-hidden focus:ring-2 focus:ring-[#5fa6f3]/20"
                  />
                </div>
              </div>
              <div className="mt-5 flex justify-end">
                <button
                  onClick={handlePasswordChange}
                  className="px-5 py-2.5 bg-[#5fa6f3] text-white rounded-lg text-sm font-medium hover:bg-[#27346b]"
                >
                  Mettre à jour
                </button>
              </div>
            </section>

            <section className="bg-white border border-gray-200 rounded-2xl p-6">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-semibold text-gray-900">Sessions actives</h2>
                  <p className="text-sm text-gray-600 mt-1">Contrôlez les appareils actuellement connectés.</p>
                </div>
                <button
                  onClick={handleRevokeOthers}
                  className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50"
                >
                  Révoquer les autres sessions
                </button>
              </div>

              <div className="mt-5 space-y-3">
                {loading && <p className="text-sm text-gray-500">Chargement des sessions...</p>}

                {currentSession && (
                  <div className="rounded-xl border border-[#5fa6f3]/20 bg-[#5fa6f3]/5 p-4">
                    <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
                      <div>
                        <p className="font-medium text-gray-900">{currentSession.device}</p>
                        <p className="text-sm text-gray-600">{currentSession.location} · {currentSession.ip}</p>
                      </div>
                      <span className="inline-flex w-fit items-center rounded-full bg-white px-3 py-1 text-xs font-semibold text-[#27346b] border border-[#5fa6f3]/20">
                        Session actuelle
                      </span>
                    </div>
                  </div>
                )}

                {otherSessions.map((session) => (
                  <div key={session.id} className="rounded-xl border border-gray-200 p-4">
                    <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                      <div>
                        <p className="font-medium text-gray-900">{session.device}</p>
                        <p className="text-sm text-gray-600">{session.location} · {session.ip}</p>
                        <p className="text-xs text-gray-500 mt-1">Dernière activité: {formatDateTime(session.lastActive)}</p>
                      </div>
                      <button
                        onClick={() => handleRevokeSession(session.id)}
                        className="px-3 py-2 border border-red-200 text-red-700 rounded-lg text-sm font-medium hover:bg-red-50"
                      >
                        Révoquer
                      </button>
                    </div>
                  </div>
                ))}

                {!loading && sessions.length === 0 && (
                  <p className="text-sm text-gray-500">Aucune session active détectée.</p>
                )}
              </div>
            </section>
          </div>

          <section className="bg-white border border-gray-200 rounded-2xl p-6 h-fit">
            <h2 className="text-xl font-semibold text-gray-900">Journal récent</h2>
            <p className="text-sm text-gray-600 mt-1">Connexions, changements sensibles et activité compte.</p>
            <div className="mt-5 space-y-3">
              {loading && <p className="text-sm text-gray-500">Chargement du journal...</p>}
              {auditLogs.map((entry) => (
                <div key={entry.id} className="rounded-xl border border-gray-200 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="font-medium text-gray-900">{entry.action}</p>
                      <p className="text-sm text-gray-600 mt-1">{entry.device} · {entry.ip}</p>
                      <p className="text-xs text-gray-500 mt-1">{formatDateTime(entry.timestamp)}</p>
                    </div>
                    <span className={`rounded-full px-2.5 py-1 text-xs font-medium ${
                      entry.status === 'success' ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'
                    }`}>
                      {entry.status === 'success' ? 'Succès' : 'Échec'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      </div>

    </DashboardLayout>
  );
}
