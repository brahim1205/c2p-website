import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { examWithSubmissionStats } from './learning-assessments-read.service.js';

describe('examWithSubmissionStats', () => {
  it('derives counts and average grade from the submissions', () => {
    const exam = examWithSubmissionStats(
      { id: 7001, participants: 0, submitted: 0, avg_grade: null },
      [{ grade: 17 }, { grade: 14 }, { grade: null }],
    );
    assert.equal(exam.submitted, 3);
    assert.equal(exam.participants, 3);
    assert.equal(exam.avg_grade, 15.5);
    assert.equal(exam.id, 7001);
  });

  it('keeps a larger planned participant count and no average without grades', () => {
    const exam = examWithSubmissionStats({ id: 1, participants: 25 }, [{ grade: null }]);
    assert.equal(exam.participants, 25);
    assert.equal(exam.avg_grade, null);
  });
});
