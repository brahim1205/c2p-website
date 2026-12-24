import { Link } from 'react-router-dom';
import {
  getCourseDeliveryBadgeClass,
  getCourseDeliveryIcon,
  getCourseDeliveryLabel,
} from '@/lib/courseDelivery';
import {
  getCourseBranchBadgeClass,
  getCourseBranchDescription,
  getCourseBranchLabel,
} from '@/lib/courseBranch';
import {
  formatCoursePrice,
  getCourseImage,
  isPaidCourse,
  normalizeCourseLevel,
  type Course,
  type FormationDetailTab,
} from './formationDetailModel';

import { plural } from '@/lib/formatters';
export { FormationContextSidebar } from './FormationContextSidebar';
export { CurriculumTab } from './FormationCurriculumTab';
export { ReviewsTab } from './FormationReviewsTab';

export function FormationHero({
  course,
  totalLessons,
  previewLessons,
  hasEnrollment,
  onEnroll,
}: {
  course: Course;
  totalLessons: number;
  previewLessons: number;
  hasEnrollment: boolean;
  onEnroll: () => void;
}) {
  return (
    <div className="relative overflow-hidden bg-[#eef8f4] text-accent">
      <div className="absolute inset-y-0 right-0 hidden w-1/2 opacity-20 lg:block">
        <img src={getCourseImage(course)} alt="" className="w-full h-full object-cover object-top" />
      </div>
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_82%_20%,rgba(26,154,150,0.18),transparent_28%),radial-gradient(circle_at_12%_80%,rgba(249,200,70,0.20),transparent_30%)]"></div>

      <div className="relative max-w-7xl mx-auto px-4 py-8 sm:px-6 sm:py-10 lg:px-8 lg:py-12">
        <Link to="/espace-numerique" className="mb-6 inline-flex items-center gap-2 rounded-full border border-[#d6eee7] bg-white/80 px-4 py-2 text-sm font-semibold text-[#0f766e] shadow-xs hover:bg-white">
          <i className="ri-arrow-left-line"></i>
          <span>Retour aux formations</span>
        </Link>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3 lg:gap-8">
          <div className="lg:col-span-2">
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <span className="rounded-full bg-primary px-3 py-1 text-xs font-semibold text-white sm:text-sm">
                {course.category}
              </span>
              <span className={`rounded-full border px-3 py-1 text-xs font-medium sm:text-sm ${getCourseBranchBadgeClass(course.program_branch)}`}>
                {getCourseBranchLabel(course.program_branch)}
              </span>
              <span className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs font-medium sm:text-sm ${getCourseDeliveryBadgeClass(course.delivery_mode)}`}>
                <i className={getCourseDeliveryIcon(course.delivery_mode)}></i>
                <span>{getCourseDeliveryLabel(course.delivery_mode)}</span>
              </span>
              <span className="rounded-full border border-[#d6eee7] bg-white px-3 py-1 text-xs font-medium text-accent shadow-xs sm:text-sm">
                {normalizeCourseLevel(course.level)}
              </span>
            </div>

            <h1 className="mb-4 text-3xl font-black leading-tight text-accent sm:text-4xl md:text-5xl sm:leading-10 md:leading-none">{course.title}</h1>
            <p className="mb-5 line-clamp-3 max-w-3xl text-base font-medium leading-8 text-[#475569] sm:mb-6 sm:text-lg sm:leading-7">
              {course.subtitle || course.description || 'Formation professionnelle de qualité pour développer vos compétences.'}
            </p>

            <div className="mb-5 flex flex-wrap items-center gap-4 sm:mb-6 sm:gap-6">
              <HeroMetric icon="ri-group-line" label={`${course.students_count || 0} apprenants`} />
              <HeroMetric icon="ri-time-line" label={course.duration || 'N/A'} />
              <HeroMetric icon="ri-book-line" label={plural(course.modules || 0, 'module(s)')} />
              <HeroMetric icon="ri-play-list-line" label={`${totalLessons} leçons`} />
            </div>

            <div className="flex items-center gap-3 sm:gap-4">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-primary shadow-xs sm:h-12 sm:w-12">
                <i className="ri-user-star-line text-xl"></i>
              </div>
              <div>
                <div className="text-sm text-accent-light">Formateur</div>
                <div className="text-base font-bold text-accent">{course.instructor_name || 'Équipe pédagogique C2P'}</div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-1">
            <div className="sticky top-24 rounded-[28px] border border-[#d6eee7] bg-white p-4 text-gray-900 shadow-[0_28px_80px_rgba(15,28,53,0.12)] sm:p-6">
              <div className="mb-4 aspect-video overflow-hidden rounded-2xl bg-[#f8fafc]">
                <img src={getCourseImage(course)} alt={course.title} className="w-full h-full object-cover object-top" />
              </div>

              <div className="mb-4 text-2xl font-bold text-teal-600 sm:text-3xl">
                {formatCoursePrice(course)}
              </div>

              <button
                type="button"
                onClick={onEnroll}
                className="mb-3 w-full rounded-xl bg-primary px-5 py-3 text-sm font-bold text-white shadow-[0_14px_34px_rgba(26,154,150,0.22)] transition-colors hover:bg-primary-dark sm:px-6 sm:text-base"
              >
                {hasEnrollment
                  ? 'Accéder à mon apprentissage'
                  : isPaidCourse(course)
                    ? 'Payer et accéder à la formation'
                    : 'S’inscrire gratuitement'}
              </button>

              <div className="mt-6 pt-6 border-t border-gray-200 space-y-3">
                <HeroDetail label="Branche" value={getCourseBranchLabel(course.program_branch)} />
                <HeroDetail label="Format" value={getCourseDeliveryLabel(course.delivery_mode)} />
                <HeroDetail label="Durée" value={course.duration || 'N/A'} />
                <HeroDetail label="Modules" value={String(course.modules || 0)} />
                <HeroDetail label="Leçons d’aperçu" value={String(previewLessons)} />
                <HeroDetail label="Certificat" value="Oui" />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function HeroMetric({ icon, label }: { icon: string; label: string }) {
  return (
    <div className="flex items-center gap-2 rounded-full border border-[#d6eee7] bg-white/80 px-3 py-2 shadow-xs">
      <i className={`${icon} text-base text-primary`}></i>
      <span className="text-sm font-semibold text-[#334155]">{label}</span>
    </div>
  );
}

function HeroDetail({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between text-sm">
      <span className="text-gray-600">{label}</span>
      <span className="font-medium">{value}</span>
    </div>
  );
}

export function FormationTabs({
  activeTab,
  totalLessons,
  onChange,
}: {
  activeTab: FormationDetailTab;
  totalLessons: number;
  onChange: (tab: FormationDetailTab) => void;
}) {
  const tabs = [
    { id: 'overview' as const, label: 'Vue d’ensemble' },
    { id: 'curriculum' as const, label: `Programme (${totalLessons} leçons)` },
    { id: 'reviews' as const, label: 'Avis' },
  ];

  return (
    <div className="sticky top-16 z-40 border-b border-gray-200 bg-white">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex gap-6 overflow-x-auto" role="tablist" aria-label="Navigation de la fiche formation">
          {tabs.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              id={`course-tab-${tab.id}`}
              aria-selected={activeTab === tab.id}
              aria-controls={`course-panel-${tab.id}`}
              onClick={() => onChange(tab.id)}
              className={`py-3 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${activeTab === tab.id ? 'border-teal-600 text-teal-600' : 'border-transparent text-gray-600 hover:text-gray-900'}`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

export function OverviewTab({
  course,
  objectives,
  requirements,
  tools,
  audience,
}: {
  course: Course;
  objectives: string[];
  requirements: string[];
  tools: string[];
  audience: string[];
}) {
  return (
    <div className="space-y-8" role="tabpanel" id="course-panel-overview" aria-labelledby="course-tab-overview">
      <div>
        <h2 className="mb-4 text-xl font-bold text-gray-900 sm:text-2xl">Description</h2>
        <p className="text-base text-gray-700 leading-relaxed">
          {course.description || 'Cette formation vous donnera les compétences essentielles pour progresser avec une structure claire et des cas pratiques.'}
        </p>
      </div>

      <div className="rounded-2xl border border-[#d7e6fb] bg-[#f8fbff] px-4 py-4">
        <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-semibold ${getCourseBranchBadgeClass(course.program_branch)}`}>
          {getCourseBranchLabel(course.program_branch)}
        </span>
        <p className="mt-3 text-sm leading-7 text-[#31445f]">
          {getCourseBranchDescription(course.program_branch)}
        </p>
      </div>

      {objectives.length > 0 ? <ChecklistBlock title="Ce que vous allez apprendre" items={objectives} icon="ri-check-line text-teal-600" grid /> : null}
      <ChecklistBlock title="Prérequis" items={requirements} icon="ri-checkbox-circle-line text-gray-400" />
      {audience.length > 0 ? <ChecklistBlock title="À qui s'adresse ce cours ?" items={audience} icon="ri-user-heart-line text-teal-600" /> : null}

      {tools.length > 0 && (
        <div>
          <h2 className="mb-4 text-xl font-bold text-gray-900 sm:text-2xl">Outils</h2>
          <div className="flex flex-wrap gap-2">
            {tools.map((tool) => (
              <span key={tool} className="rounded-full border border-teal-100 bg-teal-50 px-3 py-1.5 text-sm font-medium text-teal-800">
                {tool}
              </span>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function ChecklistBlock({ title, items, icon, grid = false }: { title: string; items: string[]; icon: string; grid?: boolean }) {
  return (
    <div>
      <h2 className="mb-4 text-xl font-bold text-gray-900 sm:text-2xl">{title}</h2>
      <div className={grid ? 'grid grid-cols-1 md:grid-cols-2 gap-3' : 'space-y-2'}>
        {items.map((item) => (
          <div key={item} className="flex items-start space-x-3">
            <i className={`${icon} text-base mt-0.5`}></i>
            <span className="text-sm text-gray-700">{item}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
