import { describe, expect, it } from 'vitest';
import type { ApprenantCertificate, ApprenantEnrollment, ApprenantExam, ApprenantSubmission } from '@/lib/apprenantDashboardApi';
import { activeEnrollments, computeHomeStats, estimateTotalHours, issuedCertificates } from './homeModel';
import { computeExamStats, filterExams, getStatusLabel, isAwaitingGrade, withMyStatus } from './examens/examensModel';
import { buildFocusAreas, buildLearningCourses, buildProgressionPriorities, buildProgressionSummary, formatLearningTime } from './progression/progressionModel';
import { getLearningHistoryStats, mergeHistoryWithEnrollments } from './historique/historiqueModel';

const enrollment = (overrides: Partial<ApprenantEnrollment> = {}): ApprenantEnrollment => ({
  id: 1,
  course_id: 201,
  progress: 0,
  grade: null,
  status: 'active',
  last_active: '2026-12-20T10:00:00.000Z',
  courses: { id: 201, title: 'Marketing digital', category: 'communication', modules: 4, duration: '24h', thumbnail: null },
  ...overrides,
});
const certificate = (status: string, id = 1): ApprenantCertificate => ({
  id, student_id: 'usr', title: 'Certificat', course_name: 'Cours', grade: null, status,
  certificate_id: null, certificate_number: status === 'issued' ? `C2P-${id}` : null, issued_at: status === 'issued' ? '2026-12-01T00:00:00.000Z' : null,
});

describe('accueil apprenant', () => {
  it('ne compte que les certificats délivrés', () => {
    const certificates = [certificate('in_progress', 1), certificate('issued', 2), certificate('revoked', 3), certificate('in_progress', 4)];
    expect(issuedCertificates(certificates).map((item) => item.id)).toEqual([2]);
    expect(computeHomeStats([], certificates).issuedCount).toBe(1);
  });

  it('propose les formations juste commencées (0 %) parmi celles à reprendre, les plus avancées d’abord', () => {
    const list = [enrollment({ id: 1, progress: 0 }), enrollment({ id: 2, progress: 100 }), enrollment({ id: 3, progress: 40 })];
    expect(activeEnrollments(list).map((item) => item.id)).toEqual([3, 1]);
    const stats = computeHomeStats(list, []);
    expect(stats).toMatchObject({ totalEnrolled: 3, activeCount: 2, completedCount: 1, averageProgress: 47 });
  });

  it('additionne des durées en texte libre sans concaténer les chiffres', () => {
    const withDuration = (duration: string | null) => enrollment({ courses: { id: 1, title: 'x', category: 'x', modules: 1, duration, thumbnail: null } });
    expect(estimateTotalHours([withDuration('24h'), withDuration('18 h'), withDuration('1h30')])).toBe(44);
    expect(estimateTotalHours([withDuration('6 semaines, 12 h')])).toBe(12);
    expect(estimateTotalHours([withDuration('90 min'), withDuration(null), withDuration('à définir')])).toBe(2);
  });
});

describe('examens apprenant', () => {
  const exam = (id: number, type: ApprenantExam['type'] = 'quiz') => ({ id, type, title: `Examen ${id}` }) as unknown as ApprenantExam;
  const submission = (examId: number, status: string, grade: number | null, extra: Partial<ApprenantSubmission> = {}) =>
    ({ id: examId * 10, exam_id: examId, status, grade, ...extra }) as unknown as ApprenantSubmission;

  it('associe à chaque examen la copie de l’apprenant', () => {
    const [todo, graded, retry] = withMyStatus([exam(1), exam(2), exam(3)], [
      submission(2, 'graded', 16, { feedback: 'Bien' } as Partial<ApprenantSubmission>),
      submission(3, 'graded', 6, { can_retry: true, attempt: 1 } as Partial<ApprenantSubmission>),
    ]);
    expect(todo).toMatchObject({ submitted: false, myStatus: null, attempt: 0, canRetry: false });
    expect(graded).toMatchObject({ submitted: true, myGrade: 16, myStatus: 'graded', myFeedback: 'Bien', attempt: 1 });
    expect(retry.canRetry).toBe(true);
  });

  it('compte une copie rendue en retard et non notée comme « à corriger »', () => {
    expect(isAwaitingGrade({ status: 'late', grade: null })).toBe(true);
    expect(isAwaitingGrade({ status: 'late', grade: 12 })).toBe(false);
    expect(isAwaitingGrade({ status: 'pending' })).toBe(true);
    expect(isAwaitingGrade({ status: 'graded', grade: 12 })).toBe(false);

    const submissions = [submission(1, 'late', null), submission(2, 'pending', null), submission(3, 'graded', 14)];
    const exams = withMyStatus([exam(1), exam(2), exam(3), exam(4)], submissions);
    expect(computeExamStats(exams, submissions)).toEqual({ total: 4, todo: 1, pending: 2, graded: 1 });
    expect(filterExams(exams, 'pending').map((item) => item.id)).toEqual([1, 2]);
    expect(filterExams(exams, 'graded').map((item) => item.id)).toEqual([3]);
    expect(filterExams(exams, 'todo').map((item) => item.id)).toEqual([4]);
    expect(getStatusLabel('late')).toBe('En retard');
  });
});

describe('progression apprenant', () => {
  it('borne les leçons terminées et estime le temps à partir de la durée du cours', () => {
    const [course] = buildLearningCourses([enrollment({ progress: 50, course_lessons_count: 4, completed_lessons_estimate: 9 })]);
    expect(course.completedLessons).toBe(4);

    const courses = buildLearningCourses([
      enrollment({ progress: 50, course_lessons_count: 4, completed_lessons_estimate: 2, courses: { id: 1, title: 'A', category: 'communication', modules: 4, duration: '1h30', thumbnail: null } }),
      enrollment({ id: 2, course_id: 202, progress: 100, course_lessons_count: 2, completed_lessons_estimate: 2, courses: { id: 2, title: 'B', category: 'informatique', modules: 2, duration: '24h', thumbnail: null } }),
    ]);
    const summary = buildProgressionSummary(courses);
    // 1 h 30 sur 4 leçons, 2 terminées = 45 min ; le cours terminé de 24 h ajoute 24 h.
    expect(summary.effectiveLearningTimeSeconds).toBe(45 * 60 + 24 * 3600);
    expect(summary).toMatchObject({ completedCourses: 1, inProgressCourses: 1, totalLessons: 6, totalCompletedLessons: 4, averageProgress: 75 });
    expect(formatLearningTime(summary.effectiveLearningTimeSeconds)).toBe('24h 45');
  });

  it('préfère le temps réellement passé quand il est connu', () => {
    const courses = buildLearningCourses([enrollment({ progress: 50, learning_time_seconds: 600 })]);
    expect(buildProgressionSummary(courses).effectiveLearningTimeSeconds).toBe(600);
  });

  it('regroupe par domaine et priorise les cours délaissés', () => {
    const now = Date.now();
    const daysAgo = (days: number) => new Date(now - days * 86_400_000).toISOString();
    const courses = buildLearningCourses([
      enrollment({ id: 1, course_id: 1, progress: 20, last_active: daysAgo(1) }),
      enrollment({ id: 2, course_id: 2, progress: 60, last_active: daysAgo(12) }),
      enrollment({ id: 3, course_id: 3, progress: 100, last_active: daysAgo(30) }),
    ]);
    expect(buildProgressionPriorities(courses).map((course) => course.courseId)).toEqual([2, 1]);
    const [area] = buildFocusAreas(courses);
    expect(area).toMatchObject({ label: 'communication', coursesCount: 3, completedCourses: 1, progress: 60 });
  });
});

describe('historique apprenant', () => {
  it('trie par dernière activité et calcule la progression globale', () => {
    const history = mergeHistoryWithEnrollments([
      enrollment({ id: 1, course_id: 1, progress: 50, course_lessons_count: 4, completed_lessons_estimate: 2, last_active: '2026-12-01T00:00:00.000Z' }),
      enrollment({ id: 2, course_id: 2, progress: 100, course_lessons_count: 2, completed_lessons_estimate: 2, last_active: '2026-12-10T00:00:00.000Z', courses: null, course_name: 'React' }),
    ]);
    expect(history.map((entry) => entry.title)).toEqual(['React', 'Marketing digital']);
    expect(getLearningHistoryStats(history)).toEqual({ totalCompleted: 4, totalLessons: 6, completedCourses: 1, globalProgress: 67 });
  });
});
