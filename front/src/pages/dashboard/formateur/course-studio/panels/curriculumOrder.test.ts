import { describe, expect, it } from 'vitest';
import type { StudioProgram } from '../studioModel';
import { buildCurriculum, moveLesson, moveSection, sameOrder, stepLesson, toOrder } from './curriculumOrder';

const order = () => [
  { id: 's1', lesson_ids: ['a', 'b'] },
  { id: 's2', lesson_ids: ['c'] },
  { id: 's3', lesson_ids: [] },
];

describe('buildCurriculum', () => {
  it('sorts sections and lessons by position', () => {
    const program = {
      course: { id: 1 },
      sections: [{ id: 's2', position: 2 }, { id: 's1', position: 1 }],
      lessons: [
        { id: 'b', section_id: 's1', position: 2 },
        { id: 'c', section_id: 's2', position: 1 },
        { id: 'a', section_id: 's1', position: 1 },
      ],
      assets: [],
    } as unknown as StudioProgram;
    expect(toOrder(buildCurriculum(program))).toEqual([
      { id: 's1', lesson_ids: ['a', 'b'] },
      { id: 's2', lesson_ids: ['c'] },
    ]);
  });
});

describe('moveSection', () => {
  it('moves a section and clamps the target index', () => {
    expect(moveSection(order(), 's1', 2).map((entry) => entry.id)).toEqual(['s2', 's3', 's1']);
    expect(moveSection(order(), 's3', -5).map((entry) => entry.id)).toEqual(['s3', 's1', 's2']);
  });

  it('ignores unknown sections', () => {
    const current = order();
    expect(moveSection(current, 'nope', 0)).toBe(current);
  });
});

describe('moveLesson', () => {
  it('moves a lesson across sections', () => {
    expect(moveLesson(order(), 'a', 's2', 1)).toEqual([
      { id: 's1', lesson_ids: ['b'] },
      { id: 's2', lesson_ids: ['c', 'a'] },
      { id: 's3', lesson_ids: [] },
    ]);
  });

  it('can drop a lesson into an empty section', () => {
    expect(moveLesson(order(), 'c', 's3', 0)[2]).toEqual({ id: 's3', lesson_ids: ['c'] });
  });
});

describe('stepLesson', () => {
  it('moves within the section', () => {
    expect(stepLesson(order(), 'b', -1)[0].lesson_ids).toEqual(['b', 'a']);
  });

  it('jumps to the neighbouring section at the edges', () => {
    expect(stepLesson(order(), 'b', 1).slice(0, 2)).toEqual([
      { id: 's1', lesson_ids: ['a'] },
      { id: 's2', lesson_ids: ['b', 'c'] },
    ]);
    expect(stepLesson(order(), 'c', -1).slice(0, 2)).toEqual([
      { id: 's1', lesson_ids: ['a', 'b', 'c'] },
      { id: 's2', lesson_ids: [] },
    ]);
  });

  it('does nothing at the very first or last position', () => {
    expect(sameOrder(stepLesson(order(), 'a', -1), order())).toBe(true);
    const last = [{ id: 's1', lesson_ids: ['a'] }];
    expect(stepLesson(last, 'a', 1)).toEqual(last);
  });
});
