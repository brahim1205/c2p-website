import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { isFutureClassSlot, isValidUrl, validateVirtualClassForm } from './virtualClassModel';
import { filterVirtualClasses, getVirtualClassStats } from './virtualClassesSessionHelpers';
import type { VirtualClass } from './virtualClassModel';

const courses = new Set(['202']);
const validForm = {
  title: 'Session Q&A',
  course_id: '202',
  class_date: '2026-12-22',
  class_time: '10:00',
  max_students: 30,
  provider: 'jitsi',
};

describe('validateVirtualClassForm', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-12-20T10:00:00'));
  });
  afterEach(() => vi.useRealTimers());

  it('accepts a future Jitsi class', () => {
    expect(validateVirtualClassForm(validForm, courses)).toEqual({});
  });

  it('refuses to schedule a class in the past', () => {
    const errors = validateVirtualClassForm({ ...validForm, class_date: '2026-12-20', class_time: '09:00' }, courses);
    expect(errors.class_date).toBe('Programmez la classe sur un horaire futur.');
    expect(isFutureClassSlot('2026-12-20', '10:30')).toBe(true);
  });

  it('requires a valid room link for custom providers', () => {
    expect(validateVirtualClassForm({ ...validForm, provider: 'custom' }, courses).room_link).toContain('obligatoire');
    expect(validateVirtualClassForm({ ...validForm, provider: 'custom', room_link: 'zoom' }, courses).room_link).toContain('URL valide');
    expect(validateVirtualClassForm({ ...validForm, provider: 'custom', room_link: 'https://meet.exemple.sn/salle' }, courses)).toEqual({});
  });

  it('only accepts http(s) links, like the API', () => {
    expect(isValidUrl('https://meet.jit.si/c2p')).toBe(true);
    expect(isValidUrl('javascript:alert(1)')).toBe(false);
    expect(isValidUrl('ftp://exemple.sn/replay.mp4')).toBe(false);
    expect(validateVirtualClassForm({ ...validForm, recording_url: 'javascript:alert(1)' }, courses).recording_url).toBeDefined();
  });

  it('checks the other fields', () => {
    const errors = validateVirtualClassForm(
      { title: 'Q', course_id: '1', class_date: '', class_time: '', max_students: 501, meeting_slug: 'a b', instructor_notes: 'x'.repeat(1201) },
      courses,
    );
    expect(Object.keys(errors).sort()).toEqual(['class_date', 'class_time', 'course_id', 'instructor_notes', 'max_students', 'meeting_slug', 'title']);
  });
});

describe('virtual class lists', () => {
  const classes = [{ status: 'scheduled' }, { status: 'live' }, { status: 'ended' }, { status: 'ended' }] as VirtualClass[];

  it('filters and counts classes by status', () => {
    expect(filterVirtualClasses(classes, 'ended')).toHaveLength(2);
    expect(filterVirtualClasses(classes, 'all')).toHaveLength(4);
    expect(getVirtualClassStats(classes)).toEqual({ scheduled: 1, live: 1, ended: 2 });
  });
});
