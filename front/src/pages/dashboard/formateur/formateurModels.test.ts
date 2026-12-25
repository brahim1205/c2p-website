import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PayoutRequest } from '@/lib/saasApi';
import { filterLearners, formatRelativeActivity, getLearnerStats, type Enrollment } from './apprenants/apprenantsModel';
import { certificateProgressLabel, filterCertificates, getCertificateStats, type Certificate } from './certificats/certificatesModel';
import { filterCommunityComments, splitCommunityThreads, type CommunityComment } from './communaute/communityModel';
import { buildPayoutBreakdown, buildRevenueTotals } from './revenus/revenueModel';

describe('certificats', () => {
  const cert = (patch: Partial<Certificate>) => ({ id: 1, status: 'in_progress', issued_at: null, ...patch }) as Certificate;

  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-20T10:00:00'));
  });
  afterEach(() => vi.useRealTimers());

  it('counts certificates issued this month of this year only', () => {
    const stats = getCertificateStats([
      cert({ status: 'issued', issued_at: '2026-12-02T09:00:00' }),
      cert({ status: 'issued', issued_at: '2025-12-15T09:00:00' }),
      cert({ status: 'issued', issued_at: '2026-11-30T09:00:00' }),
      cert({ status: 'in_progress' }),
      cert({ status: 'revoked' }),
    ]);
    expect(Object.fromEntries(stats.map((stat) => [stat.label, stat.value]))).toEqual({
      'Total certificats': '5',
      'Délivrés ce mois': '1',
      'En cours': '1',
      'Délivrés au total': '3',
    });
  });

  it('filters by status', () => {
    const certs = [cert({ status: 'issued' }), cert({ status: 'in_progress' })];
    expect(filterCertificates(certs, 'issued')).toHaveLength(1);
    expect(filterCertificates(certs, 'all')).toHaveLength(2);
  });

  it('shows the progress of an in-progress certificate', () => {
    const progress = certificateProgressLabel(cert({
      requirements: { lessons: { completed: true }, exams: [{ status: 'passed' }, { status: 'pending' }] },
    } as unknown as Partial<Certificate>));
    expect(progress).toBe('2/3 étapes');
    expect(certificateProgressLabel(cert({}))).toBeNull();
  });
});

describe('revenus', () => {
  const request = (status: string, amount: number) => ({ status, amount }) as PayoutRequest;

  it('shows what the wallet lets the instructor withdraw, not an estimate from the sales', () => {
    const totals = buildRevenueTotals(
      [{ id: 1, title: 'A', revenue: 50000, students_count: 4 }, { id: 2, title: 'B', revenue: 20000, students_count: 1 }],
      [request('paid', 30000), request('pending', 10000), request('approved', 5000), request('rejected', 99999)],
      42000,
    );
    expect(totals).toEqual({ grossRevenue: 70000, paidOut: 30000, pending: 15000, available: 42000 });
  });

  it('never shows a negative balance', () => {
    expect(buildRevenueTotals([], [request('paid', 1000)], -5).available).toBe(0);
  });

  it('counts withdrawal requests by status', () => {
    expect(buildPayoutBreakdown([request('pending', 1), request('paid', 1), request('paid', 1)])).toEqual({ pending: 1, approved: 0, paid: 2, rejected: 0 });
  });
});

describe('apprenants', () => {
  const learner = (patch: Partial<Enrollment>) => ({
    id: 1, course_id: 202, student_id: 's1', student_name: 'Awa Ndiaye', student_email: 'awa@exemple.sn', progress: 50,
    status: 'active', course_name: 'React', attention_level: 'on_track', days_since_active: 2, ...patch,
  }) as Enrollment;
  const learners = [
    learner({}),
    learner({ id: 2, student_id: 's2', student_name: 'Moussa Fall', student_email: null, course_id: 201, course_name: 'Excel', progress: 100, status: 'completed', certificate_status: 'issued', days_since_active: 30 }),
    learner({ id: 3, student_id: 's1', course_id: 201, course_name: 'Excel', progress: 0, attention_level: 'at_risk', days_since_active: 12 }),
  ];
  const all = { search: '', status: 'all', courseId: 'all', attention: 'all' };

  it('searches by name, email or course and combines filters', () => {
    expect(filterLearners(learners, { ...all, search: 'MOUSSA' })).toHaveLength(1);
    expect(filterLearners(learners, { ...all, search: 'awa@' })).toHaveLength(2);
    expect(filterLearners(learners, { ...all, search: 'excel', status: 'active' })).toHaveLength(1);
    expect(filterLearners(learners, { ...all, courseId: '202' })).toHaveLength(1);
    expect(filterLearners(learners, { ...all, attention: 'at_risk' })).toHaveLength(1);
  });

  it('counts unique learners, not enrolments', () => {
    expect(getLearnerStats(learners)).toEqual({
      uniqueStudentsCount: 2,
      activeThisWeekCount: 1,
      avgCompletion: 50,
      attentionCount: 1,
      certifiedCount: 1,
    });
    expect(getLearnerStats([]).avgCompletion).toBe(0);
  });

  it('describes the last activity', () => {
    expect(formatRelativeActivity(undefined)).toBe('-');
    expect(formatRelativeActivity(0)).toBe("Aujourd'hui");
    expect(formatRelativeActivity(1)).toBe('Hier');
    expect(formatRelativeActivity(3)).toBe('Il y a 3 jours');
    expect(formatRelativeActivity(40)).toBe('Il y a 40 j');
  });
});

describe('communauté', () => {
  const comment = (patch: Partial<CommunityComment>) => ({ id: 'c1', course_id: 202, parent_id: null, ...patch }) as CommunityComment;

  it('groups replies under their question', () => {
    const { rootComments, repliesByParent } = splitCommunityThreads([
      comment({ id: 'q1' }),
      comment({ id: 'r1', parent_id: 'q1' }),
      comment({ id: 'r2', parent_id: 'q1' }),
      comment({ id: 'q2' }),
    ]);
    expect(rootComments.map((item) => item.id)).toEqual(['q1', 'q2']);
    expect(repliesByParent.q1.map((item) => item.id)).toEqual(['r1', 'r2']);
  });

  it('filters comments by course', () => {
    const comments = [comment({ course_id: 202 }), comment({ id: 'c2', course_id: 201 })];
    expect(filterCommunityComments(comments, '201')).toHaveLength(1);
    expect(filterCommunityComments(comments, 'all')).toHaveLength(2);
  });
});
