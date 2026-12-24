import { describe, expect, it } from 'vitest';
import {
  buildSubmissionChecklist,
  formatClock,
  formatDuration,
  isStudioPanel,
  lessonPayload,
  panelIsComplete,
  parseDurationSeconds,
  readErrorMessage,
  studioPath,
  totalProgramSeconds,
  type StudioCourse,
  type StudioLesson,
  type StudioProgram,
} from './studioModel';

const course = (patch: Partial<StudioCourse> = {}) => ({
  id: 12,
  title: 'Excel pour gérer son commerce',
  category: 'bureautique',
  description: 'Un cours pratique.',
  subtitle: 'Maîtrisez les tableaux',
  duration: '2 h',
  thumbnail: '/uploads/cover.png',
  is_free: false,
  price: 15000,
  delivery_mode: 'online',
  objectives: ['a', 'b', 'c', 'd'],
  target_audience: ['Commerçants'],
  ...patch,
}) as StudioCourse;

const lesson = (patch: Partial<StudioLesson> = {}) => ({
  id: 1,
  course_id: 12,
  section_id: 10,
  title: 'Bienvenue',
  description: null,
  type: 'video',
  duration: '5:00',
  is_preview: true,
  position: 1,
  ...patch,
}) as StudioLesson;

const program = (patch: Partial<StudioProgram> = {}): StudioProgram => ({
  course: course(),
  sections: [{ id: 10, course_id: 12, title: 'Introduction', description: null, position: 1 }],
  lessons: [lesson()],
  assets: [{ id: 99, lesson_id: 1, section_id: 10, course_id: 12, title: 'intro.mp4', asset_type: 'video' } as StudioProgram['assets'][number]],
  ...patch,
});

describe('parseDurationSeconds', () => {
  it.each([
    ['12:30', 750],
    ['1:02:00', 3720],
    ['15 min', 900],
    ['1h30', 5400],
    ['2 h', 7200],
    ['45 s', 45],
    ['1,5 h', 5400],
    ['20', 1200],
    ['', 0],
    [null, 0],
    ['bientôt', 0],
  ])('%s -> %i s', (input, expected) => {
    expect(parseDurationSeconds(input)).toBe(expected);
  });
});

describe('formatDuration / formatClock', () => {
  it('formats totals for the course page', () => {
    expect(formatDuration(0)).toBe('');
    expect(formatDuration(45)).toBe('45 s');
    expect(formatDuration(42 * 60)).toBe('42 min');
    expect(formatDuration(3 * 3600 + 5 * 60)).toBe('3 h 05 min');
    expect(formatDuration(2 * 3600)).toBe('2 h');
  });

  it('formats video lengths as a clock', () => {
    expect(formatClock(65)).toBe('1:05');
    expect(formatClock(3725)).toBe('1:02:05');
    expect(formatClock(-4)).toBe('0:00');
  });

  it('sums lesson durations, ignoring unknown formats', () => {
    expect(totalProgramSeconds([lesson({ duration: '10:00' }), lesson({ duration: '1h' }), lesson({ duration: 'n/a' })])).toBe(4200);
  });
});

describe('buildSubmissionChecklist', () => {
  it('marks a complete online course as ready, without a live-session item', () => {
    const checklist = buildSubmissionChecklist(program());
    expect(checklist.every((item) => item.done)).toBe(true);
    expect(checklist.some((item) => item.id === 'live')).toBe(false);
  });

  it('blocks submission on the required items only', () => {
    const checklist = buildSubmissionChecklist(program({
      course: course({ description: '  ', thumbnail: null, objectives: ['a'], is_free: false, price: 0 }),
      lessons: [],
      assets: [],
    }));
    const missingRequired = checklist.filter((item) => item.required && !item.done).map((item) => item.id);
    expect(missingRequired).toEqual(['lessons', 'description', 'thumbnail', 'pricing']);
    expect(checklist.find((item) => item.id === 'objectives')).toMatchObject({ done: false, required: false });
  });

  it('asks hybrid courses for a planned live session', () => {
    const hybrid = program({ course: course({ delivery_mode: 'hybrid' }) });
    expect(buildSubmissionChecklist(hybrid).find((item) => item.id === 'live')?.done).toBe(false);
    expect(buildSubmissionChecklist(hybrid, 2).find((item) => item.id === 'live')?.done).toBe(true);
  });

  it('accepts a free course without a price', () => {
    const free = buildSubmissionChecklist(program({ course: course({ is_free: true, price: 0 }) }));
    expect(free.find((item) => item.id === 'pricing')?.done).toBe(true);
  });

  it('reports panel completeness', () => {
    const checklist = buildSubmissionChecklist(program({ course: course({ subtitle: '' }) }));
    expect(panelIsComplete('accueil', checklist)).toBe(false);
    expect(panelIsComplete('programme', checklist)).toBe(true);
  });
});

describe('studio helpers', () => {
  it('validates panel slugs from the URL', () => {
    expect(isStudioPanel('tarifs')).toBe(true);
    expect(isStudioPanel('prix')).toBe(false);
    expect(isStudioPanel(undefined)).toBe(false);
  });

  it('builds studio links', () => {
    expect(studioPath('abc 1')).toBe('/dashboard/formateur/mes-cours/abc%201/gerer/programme');
    expect(studioPath(7, 'tarifs')).toBe('/dashboard/formateur/mes-cours/7/gerer/tarifs');
  });

  it('reads API error messages with a fallback', () => {
    expect(readErrorMessage(new Error('Titre trop court'), 'Erreur')).toBe('Titre trop court');
    expect(readErrorMessage({ message: '  ' }, 'Erreur')).toBe('Erreur');
    expect(readErrorMessage(null, 'Erreur')).toBe('Erreur');
  });

  it('sends a full lesson payload with the patch applied', () => {
    const payload = lessonPayload(lesson({ content: null }), { title: 'Nouveau titre', is_preview: false });
    expect(payload).toMatchObject({ id: 1, section_id: '10', title: 'Nouveau titre', content: '', is_preview: false, status: 'published', exam_id: null });
  });
});
