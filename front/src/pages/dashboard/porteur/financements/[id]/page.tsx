import { useEffect, useMemo, useState } from 'react';
import { statusLabel } from '@/lib/statusLabels';
import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import DashboardLayout from '../../../components/DashboardLayout';
import Breadcrumb from '@/components/base/Breadcrumb';
import { useToast } from '@/hooks/useToast';
import { useAuth } from '@/hooks/useAuth';
import { fetchOwnerFundingRoundDetail, type ProjectDocument } from '@/lib/projectApi';
import { formatCurrency, formatDate } from '@/lib/formatters';
import { openHtmlPreview } from '@/lib/downloads';
import { queryKeys } from '@/lib/queryKeys';

export default function PorteurFinancementDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const { success, error } = useToast();
  const [activeTab, setActiveTab] = useState<'overview' | 'investors' | 'documents' | 'history'>('overview');

  const roundQuery = useQuery({
    queryKey: queryKeys.porteur.fundingDetail(user?.id, id),
    queryFn: () => fetchOwnerFundingRoundDetail(user!.id, id!),
    enabled: Boolean(user?.id && id),
  });

  useEffect(() => {
    if (roundQuery.isError) {
      console.error(roundQuery.error);
      error('Erreur', 'Impossible de charger cette levée de fonds.');
    }
  }, [error, roundQuery.error, roundQuery.isError]);

  const loading = roundQuery.isLoading;
  const round = roundQuery.data?.round ?? null;
  const investors = useMemo(() => roundQuery.data?.investors ?? [], [roundQuery.data?.investors]);
  const documents = useMemo(() => roundQuery.data?.documents ?? [], [roundQuery.data?.documents]);
  const history = useMemo(() => roundQuery.data?.history ?? [], [roundQuery.data?.history]);

  const progress = useMemo(() => {
    if (!round?.target_amount) return 0;
    return Math.max(0, Math.min(100, Math.round((round.raised_amount / round.target_amount) * 100)));
  }, [round]);

  const handleOpenDocument = (document: ProjectDocument) => {
    if (!round) return;
    openHtmlPreview(`${round.project_title}-${document.name}`, `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8" />
  <title>${document.name}</title>
  <style>
    body { font-family: Arial, sans-serif; background: #f4f6f5; color: #111; margin: 0; padding: 40px; }
    main { max-width: 760px; margin: 0 auto; background: #fff; border-radius: 20px; border: 1px solid #dce3e1; padding: 32px; }
  </style>
</head>
<body>
  <main>
    <h1>${document.name}</h1>
    <p>Levée : ${round.project_title}</p>
    <p>Type : ${round.type}</p>
    <p>Categorie : ${document.category}</p>
    <p>Date : ${formatDate(document.date)}</p>
  </main>
</body>
</html>`);
    success('Document prêt', `Le document "${document.name}" a été ouvert.`);
  };

  if (!loading && !round) {
    return (
      <DashboardLayout>
        <div className="max-w-5xl mx-auto">
          <Breadcrumb items={[{ label: 'Dashboard', path: '/dashboard' }, { label: 'Porteur', path: '/dashboard/porteur' }, { label: 'Financements', path: '/dashboard/porteur/financements' }, { label: 'Détail' }]} />
          <div className="py-20 text-center">
            <h2 className="text-2xl font-bold text-gray-900 mb-3">Levée introuvable</h2>
            <Link to="/dashboard/porteur/financements" className="inline-flex px-4 py-2 rounded-lg bg-green-600 text-white text-sm font-medium hover:bg-green-700">
              Retour aux financements
            </Link>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div className="max-w-7xl mx-auto">
        <Breadcrumb items={[{ label: 'Dashboard', path: '/dashboard' }, { label: 'Porteur', path: '/dashboard/porteur' }, { label: 'Financements', path: '/dashboard/porteur/financements' }, { label: round?.project_title || 'Détail' }]} />

        {loading ? (
          <p className="text-sm text-gray-500">Chargement de la levée...</p>
        ) : round && (
          <>
            <div className="grid gap-6 xl:grid-cols-[1.1fr_0.9fr] mb-8">
              <section className="bg-white rounded-2xl border border-gray-200 p-6">
                <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between mb-6">
                  <div>
                    <span className="px-3 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-700">{statusLabel(round.type)}</span>
                    <h1 className="text-3xl font-bold text-gray-900 mt-3">{round.project_title}</h1>
                    <p className="text-gray-600 mt-2">{round.description}</p>
                  </div>
                  <span className={`px-3 py-1 rounded-full text-xs font-medium ${round.status === 'termine' ? 'bg-green-100 text-green-700' : 'bg-blue-100 text-blue-700'}`}>
                    {round.status === 'termine' ? 'Terminée' : 'En cours'}
                  </span>
                </div>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="rounded-xl bg-gray-50 p-4"><p className="text-xs text-gray-500">Objectif</p><p className="text-lg font-semibold text-gray-900">{formatCurrency(round.target_amount)}</p></div>
                  <div className="rounded-xl bg-gray-50 p-4"><p className="text-xs text-gray-500">Levé</p><p className="text-lg font-semibold text-gray-900">{formatCurrency(round.raised_amount)}</p></div>
                  <div className="rounded-xl bg-gray-50 p-4"><p className="text-xs text-gray-500">Valorisation</p><p className="text-lg font-semibold text-gray-900">{formatCurrency(round.valuation)}</p></div>
                  <div className="rounded-xl bg-gray-50 p-4"><p className="text-xs text-gray-500">Autonomie financière</p><p className="text-lg font-semibold text-gray-900">{round.runway || '-'}</p></div>
                </div>
              </section>

              <section className="bg-white rounded-2xl border border-gray-200 p-6">
                <h2 className="text-xl font-semibold text-gray-900 mb-4">Exécution</h2>
                <div className="flex items-end justify-between mb-2">
                  <p className="text-sm text-gray-600">Progression de la levée</p>
                  <p className="text-2xl font-bold text-gray-900">{progress}%</p>
                </div>
                <div className="w-full h-3 rounded-full bg-gray-200 mb-4">
                  <div className="h-3 rounded-full bg-green-500" style={{ width: `${progress}%` }}></div>
                </div>
                <p className="text-sm text-gray-600">Date limite : {formatDate(round.deadline)}</p>
                <p className="text-sm text-gray-600 mt-1">Début : {formatDate(round.start_date)}</p>
                <p className="text-sm text-gray-600 mt-1">Prochain jalon : {round.next_milestone || '-'}</p>
              </section>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 overflow-hidden">
              <div className="flex flex-wrap gap-2 border-b border-gray-200 px-6 py-4">
                {[
                  ['overview', 'Vue générale'],
                  ['investors', 'Investisseurs'],
                  ['documents', 'Documents'],
                  ['history', 'Historique'],
                ].map(([key, label]) => (
                  <button
                    key={key}
                    onClick={() => setActiveTab(key as typeof activeTab)}
                    className={`px-4 py-2 rounded-lg text-sm font-medium ${activeTab === key ? 'bg-green-600 text-white' : 'text-gray-600 hover:bg-gray-50'}`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="p-6">
                {activeTab === 'overview' && (
                  <div className="grid gap-6 lg:grid-cols-2">
                    <div className="rounded-xl border border-gray-200 p-5">
                      <h3 className="text-lg font-semibold text-gray-900 mb-3">Dossier</h3>
                      <div className="space-y-2 text-sm text-gray-700">
                        <p>Présentation : {round.pitch_deck ? 'Disponible' : 'Manquant'}</p>
                        <p>Business plan : {round.business_plan ? 'Disponible' : 'Manquant'}</p>
                        <p>Dépenses mensuelles : {formatCurrency(round.burn_rate)}</p>
                        <p>Revenus mensuels : {formatCurrency(round.revenue)}</p>
                      </div>
                    </div>
                    <div className="rounded-xl border border-gray-200 p-5">
                      <h3 className="text-lg font-semibold text-gray-900 mb-3">Synthèse investisseurs</h3>
                      <div className="space-y-2 text-sm text-gray-700">
                        <p>Nombre d’investisseurs : {investors.length}</p>
                        <p>Chèque moyen : {formatCurrency(investors.length ? investors.reduce((sum, investor) => sum + investor.amount, 0) / investors.length : 0)}</p>
                        <p>Part active : {investors.filter((investor) => investor.status === 'active').length}</p>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab === 'investors' && (
                  <div className="space-y-3">
                    {investors.map((investor) => (
                      <div key={investor.id} className="rounded-xl border border-gray-200 p-4 flex items-center justify-between">
                        <div>
                          <p className="font-medium text-gray-900">{investor.name}</p>
                          <p className="text-sm text-gray-600">{statusLabel(investor.type)} · {investor.equity}</p>
                          <p className="text-xs text-gray-500 mt-1">{investor.notes}</p>
                        </div>
                        <div className="text-right">
                          <p className="font-semibold text-gray-900">{formatCurrency(investor.amount)}</p>
                          <p className="text-xs text-gray-500">{formatDate(investor.date)}</p>
                        </div>
                      </div>
                    ))}
                    {investors.length === 0 && (
                      <div className="rounded-xl border border-dashed border-gray-300 p-8 text-center">
                        <p className="font-medium text-gray-900">Aucun investisseur renseigné</p>
                        <p className="mt-1 text-sm text-gray-500">Les investisseurs apparaîtront ici quand C2P aura rattaché des engagements à cette levée.</p>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'documents' && (
                  <div className="space-y-3">
                    {documents.map((document) => (
                      <div key={document.id} className="rounded-xl border border-gray-200 p-4 flex items-center justify-between">
                        <div>
                          <p className="font-medium text-gray-900">{document.name}</p>
                          <p className="text-sm text-gray-600">{document.category} · {document.size}</p>
                        </div>
                        <button onClick={() => handleOpenDocument(document)} className="px-3 py-2 rounded-lg border border-gray-200 text-sm font-medium text-gray-700 hover:bg-gray-50">
                          Ouvrir
                        </button>
                      </div>
                    ))}
                    {documents.length === 0 && (
                      <div className="rounded-xl border border-dashed border-gray-300 p-8 text-center">
                        <p className="font-medium text-gray-900">Aucun document disponible</p>
                        <p className="mt-1 text-sm text-gray-500">Ajoutez ou transmettez les pièces de financement pour compléter la data room.</p>
                      </div>
                    )}
                  </div>
                )}

                {activeTab === 'history' && (
                  <div className="space-y-3">
                    {history.map((entry) => (
                      <div key={entry.id} className="rounded-xl border border-gray-200 p-4">
                        <p className="font-medium text-gray-900">{entry.action}</p>
                        <p className="text-sm text-gray-600 mt-1">{entry.user}</p>
                        <p className="text-xs text-gray-500 mt-1">{formatDate(entry.date)}</p>
                      </div>
                    ))}
                    {history.length === 0 && (
                      <div className="rounded-xl border border-dashed border-gray-300 p-8 text-center">
                        <p className="font-medium text-gray-900">Aucun historique</p>
                        <p className="mt-1 text-sm text-gray-500">Les actions C2P et les changements de statut seront affichés ici.</p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          </>
        )}
      </div>
    </DashboardLayout>
  );
}
