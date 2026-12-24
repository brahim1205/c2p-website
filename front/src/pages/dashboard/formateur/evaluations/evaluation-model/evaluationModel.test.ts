import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  computeEvaluationStats,
  computeSuggestedGrade,
  getDocumentSubmissionUrl,
  getTextSubmissionContent,
  isExamTypeAllowedForDelivery,
  isPastDate,
  needsGrading,
  sameSelection,
  validateExamForm,
  validateGradeForm,
  type Exam,
  type QuizAnswer,
  type QuizChoice,
  type QuizQuestion,
  type Submission,
} from './index';

const exam = (patch: Partial<Exam>) => ({ id: 1, title: 'Quiz', type: 'quiz', max_grade: 20, avg_grade: null, participants: 0, submitted: 0, ...patch }) as Exam;
const submission = (patch: Partial<Submission>) => ({ id: 1, exam_id: 1, status: 'pending', grade: null, file_url: null, ...patch }) as Submission;

describe('needsGrading', () => {
  it('flags pending work and late work that is not graded yet', () => {
    expect(needsGrading({ status: 'pending', grade: null })).toBe(true);
    expect(needsGrading({ status: 'late', grade: null })).toBe(true);
    expect(needsGrading({ status: 'late', grade: 12 })).toBe(false);
    expect(needsGrading({ status: 'graded', grade: 15 })).toBe(false);
    expect(needsGrading({ status: 'resubmit', grade: 8 })).toBe(false);
  });
});

describe('computeEvaluationStats', () => {
  it('averages graded exams as a percentage and counts corrections to do', () => {
    const stats = computeEvaluationStats(
      [exam({ id: 1, avg_grade: 17, max_grade: 20 }), exam({ id: 2, avg_grade: 15, max_grade: 20 }), exam({ id: 3, avg_grade: null })],
      [submission({ status: 'pending' }), submission({ status: 'late' }), submission({ status: 'graded', grade: 15 })],
    );
    expect(stats).toEqual({ averageGradePercent: 80, pendingCount: 2 });
  });

  it('returns 0 without graded exams', () => {
    expect(computeEvaluationStats([exam({})], [])).toEqual({ averageGradePercent: 0, pendingCount: 0 });
  });
});

describe('computeSuggestedGrade', () => {
  const questions = [
    { id: 'q1', points: 2 },
    { id: 'q2', points: 1 },
    { id: 'q3', points: 3 },
  ] as QuizQuestion[];
  const choices = [
    { id: 'c1', question_id: 'q1', is_correct: true, position: 1 },
    { id: 'c2', question_id: 'q1', is_correct: false, position: 2 },
    { id: 'c3', question_id: 'q2', is_correct: true, position: 1 },
    { id: 'c4', question_id: 'q2', is_correct: true, position: 2 },
  ] as QuizChoice[];
  const answer = (question_id: string, selected: string[], question_type = 'single_choice') =>
    ({ question_id, selected_choice_ids: selected, question_type }) as QuizAnswer;

  it('scores closed questions only, rounded to the half point', () => {
    const grade = computeSuggestedGrade(
      [answer('q1', ['c1']), answer('q2', ['c3']), answer('q3', [], 'open')],
      questions,
      choices,
      20,
    );
    // q1 juste (2 pts), q2 incomplete (0/1), q3 ouverte ignoree : 2/3 de 20 = 13,33 -> 13,5
    expect(grade).toBe(13.5);
  });

  it('returns null when nothing can be auto-graded', () => {
    expect(computeSuggestedGrade([answer('q3', [], 'open')], questions, choices, 20)).toBeNull();
  });

  it('compares selections regardless of order', () => {
    expect(sameSelection(['c4', 'c3'], ['c3', 'c4'])).toBe(true);
    expect(sameSelection(['c3'], ['c3', 'c4'])).toBe(false);
  });
});

describe('validateExamForm', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-20T10:00:00'));
  });
  afterEach(() => vi.useRealTimers());

  it('accepts a complete form', () => {
    expect(validateExamForm({ title: 'Quiz S1', course_id: 202, exam_date: '2026-12-20', participants: 0, max_grade: 20 }, new Set(['202']))).toEqual({});
  });

  it('reports every invalid field', () => {
    const errors = validateExamForm({ title: 'Q', course_id: 999, exam_date: '2026-12-19', participants: -1, max_grade: 0 }, new Set(['202']));
    expect(Object.keys(errors).sort()).toEqual(['course_id', 'exam_date', 'max_grade', 'participants', 'title']);
  });

  it('treats invalid dates as past', () => {
    expect(isPastDate('pas une date')).toBe(true);
    expect(isPastDate('')).toBe(false);
  });
});

describe('validateGradeForm', () => {
  it('keeps the grade within the scale and the comment within 500 characters', () => {
    expect(validateGradeForm('16.5', 'Bien', 20)).toEqual({});
    expect(validateGradeForm('21', '', 20).gradeValue).toContain('entre 0 et 20');
    expect(validateGradeForm('abc', '', 20).gradeValue).toBeDefined();
    expect(validateGradeForm('10', 'x'.repeat(501), 20).feedbackValue).toBeDefined();
  });
});

describe('exam types and submission content', () => {
  it('reserves homework and projects for hybrid or onsite courses', () => {
    expect(isExamTypeAllowedForDelivery('quiz', 'online')).toBe(true);
    expect(isExamTypeAllowedForDelivery('assignment', 'online')).toBe(false);
    expect(isExamTypeAllowedForDelivery('project', 'hybrid')).toBe(true);
  });

  it('tells a typed answer from an uploaded document', () => {
    expect(getTextSubmissionContent(submission({ file_url: 'Ma réponse' }))).toBe('Ma réponse');
    expect(getDocumentSubmissionUrl(submission({ file_url: 'Ma réponse' }))).toBeNull();
    expect(getDocumentSubmissionUrl(submission({ file_url: '/uploads/rendu.pdf' }))).toBe('/uploads/rendu.pdf');
    expect(getTextSubmissionContent(submission({ file_url: 'https://exemple.sn/rendu.pdf' }))).toBeNull();
  });
});
