import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import DashboardLayout from '../../components/DashboardLayout';
import Breadcrumb from '@/components/base/Breadcrumb';
import { useAuth } from '@/hooks/useAuth';
import { useToast } from '@/hooks/useToast';
import {
  expressPartnerInterestAndNotify,
  fetchOpenProjects,
  fetchTrackedProjects,
  recordPartnerProjectAction,
  type PartnerAction,
  type PartnerType,
  type ProjectRecord,
} from '@/lib/projectApi';
import { formatShortCurrency } from '@/lib/formatters';
import { queryKeys } from '@/lib/queryKeys';

export default function PartenaireOpportunitesPage() {
  const queryClient = useQueryClient();
  const { user } = useAuth();
  const { success, error } = useToast();
  const [search, setSearch] = useState('');
  const [sectorFilter, setSectorFilter] = useState('tous');

  const opportunitiesQuery = useQuery({
    queryKey: queryKeys.partenaire.opportunities(user?.id),
    queryFn: async () => {
      const [openProjects, tracked] = await Promise.all([
        fetchOpenProjects(),
        fetchTrackedProjects(user!.id),
      ]);
      return openProjects.filter((project) => !tracked.some((item) => item.project_id === project.id));
    },
    enabled: Boolean(user?.id),
  });

  useEffect(() => {
    if (opportunitiesQuery.isError) {
      console.error(opportunitiesQuery.error);
      error('Erreur', 'Impossible de charger les opportunités.');
    }
  }, [error, opportunitiesQuery.error, opportunitiesQuery.isError]);

  const loading = opportunitiesQuery.isLoading;
  const projects: ProjectRecord[] = useMemo(() => opportunitiesQuery.data ?? [], [opportunitiesQuery.data]);

  const filteredProjects = useMemo(() => {
    return projects.filter((project) => {
      const matchesSearch = !search || [project.title, project.description || '', project.porteur_name].join(' ').toLowerCase().includes(search.toLowerCase());
      const matchesSector = sectorFilter === 'tous' || (project.sector || project.category) === sectorFilter;
      return matchesSearch && matchesSector;
    });
  }, [projects, search, sectorFilter]);

  const sectors = ['tous', ...Array.from(new Set(projects.map((project) => project.sector || project.category)))];

  const handleInterest = async (project: ProjectRecord, partnerType: PartnerType) => {
    if (!user?.id) return;
    try {
      const result = await expressPartnerInterestAndNotify({
        partner: user,
        project,
        partnerType,
        ownerMessage: `${user.firstName} ${user.lastName} souhaite etudier ${project.title} comme partenaire ${partnerType === 'technique' ? 'technique' : 'financier'}.`,
      });

      success(
        result.alreadyTracked ? 'Suivi déjà actif' : 'Intérêt manifesté',
        result.alreadyTracked ? 'Ce projet est déjà dans vos suivis.' : 'L’équipe C2P a été notifiée et le projet a été ajouté à vos suivis.',
      );
      await queryClient.invalidateQueries({ queryKey: queryKeys.partenaire.root(user.id) });
    } catch (err) {
      console.error(err);
      error('Erreur', 'Impossible d’enregistrer votre intérêt.');
    }
  };

  const handleAction = async (project: ProjectRecord, action: PartnerAction) => {
    try {
      await recordPartnerProjectAction(project.id, action);
      success('Proposition transmise', 'Le porteur et C2P seront informés après validation de votre proposition.');
    } catch (err) {
      console.error(err);
      error('Erreur', 'Impossible de transmettre cette proposition.');
    }
  };

  return (
    <DashboardLayout>
      <div className="max-w-7xl mx-auto">
        <Breadcrumb items={[{ label: 'Dashboard', path: '/dashboard' }, { label: 'Partenaire', path: '/dashboard/partenaire' }, { label: 'Opportunites' }]} />

        <div className="mb-8">
          <h1 className="text-3xl font-bold text-gray-900 mb-2">Opportunites de collaboration</h1>
          <p className="text-gray-600">Selection dynamique des projets encore ouverts a l accompagnement ou au financement.</p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
          <div className="bg-white rounded-xl border border-gray-200 p-5"><p className="text-2xl font-bold text-gray-900">{projects.length}</p><p className="text-sm text-gray-600">Projets disponibles</p></div>
          <div className="bg-white rounded-xl border border-gray-200 p-5"><p className="text-2xl font-bold text-green-600">{projects.filter((project) => project.progress >= 50).length}</p><p className="text-sm text-gray-600">Avancement superieur a 50%</p></div>
          <div className="bg-white rounded-xl border border-gray-200 p-5"><p className="text-2xl font-bold text-[#5fa6f3]">{formatShortCurrency(projects.reduce((sum, project) => sum + project.funding_goal, 0))}</p><p className="text-sm text-gray-600">Recherche totale</p></div>
          <div className="bg-white rounded-xl border border-gray-200 p-5"><p className="text-2xl font-bold text-blue-600">{projects.filter((project) => project.status === 'incubation').length}</p><p className="text-sm text-gray-600">En incubation</p></div>
        </div>

        <div className="bg-white rounded-xl border border-gray-200 p-4 mb-6">
          <div className="flex flex-col sm:flex-row gap-3">
            <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Rechercher un projet..." className="flex-1 rounded-lg border border-gray-300 px-4 py-2.5 text-sm focus:border-[#5fa6f3] focus:outline-hidden focus:ring-2 focus:ring-[#5fa6f3]/20" />
            <div className="flex gap-2 flex-wrap">
              {sectors.map((sector) => (
                <button key={sector} onClick={() => setSectorFilter(sector)} className={`px-3 py-2 rounded-lg text-sm font-medium ${sectorFilter === sector ? 'bg-[#5fa6f3] text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}>
                  {sector === 'tous' ? 'Tous' : sector}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
          {loading && <p className="text-sm text-gray-500">Chargement des opportunites...</p>}
          {!loading && filteredProjects.map((project) => (
            <div key={project.id} className="bg-white rounded-xl border border-gray-200 overflow-hidden hover:border-[#5fa6f3] transition-colors">
              <div className="p-5">
                <div className="flex items-start justify-between gap-3 mb-3">
                  <div>
                    <h3 className="font-semibold text-gray-900">{project.title}</h3>
                    <p className="text-sm text-gray-500">{project.sector || project.category} · {project.location}</p>
                  </div>
                  <span className="rounded-lg bg-[#5fa6f3]/10 px-2.5 py-1 text-sm font-bold text-[#5fa6f3]">{project.progress}%</span>
                </div>
                <div className="mb-3 flex flex-wrap gap-2">
                  {project.flagged_by_c2p ? <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-semibold text-amber-800">Sélection C2P</span> : null}
                  <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold text-teal-800">
                    Compatibilité {project.opportunity_score ?? 0}%
                  </span>
                  {project.partner_badge ? <span className="rounded-full bg-violet-50 px-3 py-1 text-xs font-semibold capitalize text-violet-800">{project.partner_badge}</span> : null}
                </div>
                {project.alert_reason ? <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">{project.alert_reason}</p> : null}
                <p className="text-sm text-gray-600 mb-4 line-clamp-3">{project.description}</p>
                <div className="grid grid-cols-2 gap-3 mb-4">
                  <div className="rounded-lg bg-gray-50 p-3"><p className="text-xs text-gray-500">Recherche</p><p className="font-semibold text-gray-900">{formatShortCurrency(project.funding_goal)}</p></div>
                  <div className="rounded-lg bg-gray-50 p-3"><p className="text-xs text-gray-500">Equipe</p><p className="font-semibold text-gray-900">{project.team_size}</p></div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Link to={`/project-center/projet/${project.id}`} className="min-w-[150px] flex-1 px-4 py-2 rounded-lg border border-gray-200 text-center text-sm font-medium text-gray-700 hover:bg-gray-50">
                    Voir le detail
                  </Link>
                  <button onClick={() => handleInterest(project, 'financier')} className="min-w-[150px] flex-1 px-4 py-2 bg-[#5fa6f3] text-white rounded-lg text-sm font-medium hover:bg-[#27346b]">
                    Interet financier
                  </button>
                  <Link to={`/dashboard/partenaire/opportunites/${project.id}/financer`} className="min-w-[150px] flex-1 rounded-lg bg-emerald-600 px-4 py-2 text-center text-sm font-medium text-white hover:bg-emerald-700">
                    Simuler un financement
                  </Link>
                </div>
                <details className="mt-3 rounded-lg border border-gray-200 bg-gray-50">
                  <summary className="cursor-pointer px-4 py-3 text-sm font-semibold text-gray-700">
                    Actions partenaire
                  </summary>
                  <div className="grid gap-2 border-t border-gray-200 p-3 sm:grid-cols-2">
                    <button onClick={() => handleInterest(project, 'technique')} className="rounded-lg border border-[#5fa6f3]/25 bg-white px-4 py-2 text-sm font-medium text-[#27346b] hover:bg-[#5fa6f3]/5">
                      Interet technique
                    </button>
                    <button onClick={() => void handleAction(project, 'mentor')} className="rounded-lg border border-blue-200 bg-white px-4 py-2 text-sm font-medium text-blue-700 hover:bg-blue-50">
                      Rejoindre les mentors
                    </button>
                    <button onClick={() => void handleAction(project, 'coach')} className="rounded-lg border border-sky-200 bg-white px-4 py-2 text-sm font-medium text-sky-700 hover:bg-sky-50">
                      Coacher
                    </button>
                    <button onClick={() => void handleAction(project, 'evaluate')} className="rounded-lg border border-violet-200 bg-white px-4 py-2 text-sm font-medium text-violet-700 hover:bg-violet-50">
                      Proposer une évaluation
                    </button>
                    <button onClick={() => void handleAction(project, 'carry')} className="rounded-lg border border-amber-200 bg-white px-4 py-2 text-sm font-medium text-amber-800 hover:bg-amber-50 sm:col-span-2">
                      Devenir co-porteur
                    </button>
                  </div>
                </details>
              </div>
            </div>
          ))}
        </div>
      </div>
    </DashboardLayout>
  );
}
