import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react';
import ConfirmModal from './components/ConfirmModal';
import NotesModal from './components/NotesModal';
import { formatTime, parseDuration } from './components/videoPlayerModel';
import { getAnswerLabel, getScoreMessage } from './components/quizTabModel';
import { findResumeLesson, getCompletedLessonIds, getCourseProgress, pickActiveLesson } from './hooks/courseSessionHelpers';
import { SYNC_EVERY_SECONDS, useCourseSessionTimer } from './hooks/useCourseSessionTimer';
import type { Course, Lesson } from './types';

const lesson = (id: number, overrides: Partial<Lesson> = {}): Lesson => ({
  id, title: `Leçon ${id}`, duration: '10 min', type: 'reading', completed: false, description: '', ...overrides,
});
const course = (lessons: Lesson[]): Course => ({
  id: 201, title: 'Cours', instructor: 'Formateur', instructorAvatar: '', category: 'x', level: 'x', duration: '2h', thumbnail: '',
  description: '', progress: 0, totalLessons: lessons.length, completedLessons: 0,
  modules: [{ id: 1, title: 'Section 1', lessons: lessons.slice(0, 2) }, { id: 2, title: 'Section 2', lessons: lessons.slice(2) }],
  quiz: [], quizAttempts: [], resources: [], comments: [],
});

afterEach(cleanup);

describe('reprise du cours', () => {
  it('reprend la dernière leçon vue, ou la suivante si elle est terminée', () => {
    const lessons = [
      lesson(1, { completed: true }),
      lesson(2, { completed: true, lastViewedAt: '2026-12-20T10:00:00Z' }),
      lesson(3, { lastViewedAt: '2026-12-01T10:00:00Z' }),
      lesson(4),
    ];
    const data = course(lessons);
    const completed = getCompletedLessonIds(data);
    expect(findResumeLesson(data, completed)?.id).toBe(3);
    expect(getCourseProgress(data, completed)).toBe(50);
    expect(findResumeLesson(data, new Set([1, 2, 3, 4]))?.id).toBe(2);
  });

  it('garde la leçon ouverte quand les données du cours sont rechargées', () => {
    const first = course([lesson(1, { completed: true }), lesson(2), lesson(3), lesson(4)]);
    const refreshed = course([lesson(1, { completed: true, note: 'relu' }), lesson(2), lesson(3), lesson(4)]);
    const open = first.modules[0].lessons[0];
    const kept = pickActiveLesson(refreshed, open, getCompletedLessonIds(refreshed));
    expect(kept?.id).toBe(1);
    expect(kept?.note).toBe('relu');
    expect(pickActiveLesson(refreshed, null, getCompletedLessonIds(refreshed))?.id).toBe(2);
    expect(pickActiveLesson(refreshed, lesson(99), new Set())?.id).toBe(1);
  });
});

describe('chrono de session', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('avance chaque seconde et n’envoie le temps qu’une fois toutes les 30 s, même si le callback change à chaque rendu', () => {
    const sent: number[] = [];
    const { result, rerender, unmount } = renderHook(
      ({ tag }) => useCourseSessionTimer({ enabled: true, syncLearningActivity: (delta) => { sent.push(delta); void tag; } }),
      { initialProps: { tag: 0 } },
    );
    for (let second = 1; second <= SYNC_EVERY_SECONDS + 5; second += 1) {
      act(() => { vi.advanceTimersByTime(1000); });
      rerender({ tag: second });
    }
    expect(result.current.sessionTimer).toBe(SYNC_EVERY_SECONDS + 5);
    expect(sent).toEqual([SYNC_EVERY_SECONDS]);
    unmount();
    expect(sent).toEqual([SYNC_EVERY_SECONDS, 5]);
  });

  it('remet le temps non envoyé en attente si l’envoi échoue', () => {
    const sync = vi.fn((_delta: number, onError: (error: unknown) => void) => onError(new Error('hors ligne')));
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    const { unmount } = renderHook(() => useCourseSessionTimer({ enabled: true, syncLearningActivity: sync }));
    act(() => { vi.advanceTimersByTime(SYNC_EVERY_SECONDS * 1000); });
    expect(sync).toHaveBeenCalledTimes(1);
    unmount();
    expect(sync).toHaveBeenLastCalledWith(SYNC_EVERY_SECONDS, expect.any(Function));
  });

  it('ne démarre pas sans cours chargé', () => {
    const sync = vi.fn();
    const { result } = renderHook(() => useCourseSessionTimer({ enabled: false, syncLearningActivity: sync }));
    act(() => { vi.advanceTimersByTime(5000); });
    expect(result.current).toEqual({ sessionTimer: 0, showSessionTimer: false });
  });
});

describe('lecteur : modèles', () => {
  it('lit les durées de vidéo et formate le temps', () => {
    expect(parseDuration('1h 05min')).toBe(3900);
    expect(parseDuration('12')).toBe(720);
    expect(parseDuration('inconnue')).toBe(300);
    expect(formatTime(125)).toBe('2:05');
  });

  it('commente le score du quiz de chapitre', () => {
    expect(getScoreMessage(2, 2)).toMatch(/Parfait/);
    expect(getScoreMessage(0, 0)).toMatch(/Aucune question/);
    expect(getAnswerLabel(1)).toBe('B');
    expect(getAnswerLabel(5)).toBe('6');
  });
});

describe('modales du lecteur', () => {
  it('enregistre une note sur la leçon', () => {
    const onSave = vi.fn();
    const onClose = vi.fn();
    render(<NotesModal isOpen lesson={lesson(7, { title: 'Personas' })} initialNote="" onSave={onSave} onClose={onClose} />);
    const dialog = screen.getByRole('dialog', { name: 'Mes notes' });
    fireEvent.change(screen.getByLabelText('Notes sur Personas'), { target: { value: 'À revoir' } });
    expect(dialog.textContent).toContain('8/1000');
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer' }));
    expect(onSave).toHaveBeenCalledWith(7, 'À revoir');
    expect(onClose).toHaveBeenCalled();
  });

  it('confirme la soumission du quiz', () => {
    const onConfirm = vi.fn();
    render(<ConfirmModal answeredCount={2} totalQuestions={3} onCancel={vi.fn()} onConfirm={onConfirm} />);
    expect(screen.getByRole('dialog', { name: 'Confirmer la soumission' }).textContent).toContain('2/3');
    fireEvent.click(screen.getByRole('button', { name: 'Confirmer' }));
    expect(onConfirm).toHaveBeenCalledTimes(1);
  });
});
