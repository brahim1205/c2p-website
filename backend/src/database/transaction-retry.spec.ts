import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { inLockOrder, isWriteConflict, retryOnWriteConflict } from './transaction-retry.js';

const conflict = () => Object.assign(new Error('Transaction failed due to a write conflict or a deadlock'), { code: 'P2034' });
const noDelay = { delayMs: () => 0 };

describe('retryOnWriteConflict', () => {
  it('retries a transaction aborted by a deadlock and returns its result', async () => {
    let calls = 0;
    const result = await retryOnWriteConflict(async () => {
      calls += 1;
      if (calls < 3) throw conflict();
      return 'saved';
    }, noDelay);
    assert.equal(result, 'saved');
    assert.equal(calls, 3);
  });

  it('gives up after the allowed attempts', async () => {
    let calls = 0;
    await assert.rejects(retryOnWriteConflict(async () => {
      calls += 1;
      throw conflict();
    }, { ...noDelay, attempts: 2 }), /deadlock/);
    assert.equal(calls, 2);
  });

  it('does not retry other errors', async () => {
    let calls = 0;
    await assert.rejects(retryOnWriteConflict(async () => {
      calls += 1;
      throw Object.assign(new Error('unique'), { code: 'P2002' });
    }, noDelay), /unique/);
    assert.equal(calls, 1);
    assert.equal(isWriteConflict(conflict()), true);
    assert.equal(isWriteConflict(null), false);
  });
});

describe('inLockOrder', () => {
  it('orders tables then ids the same way whatever the input order', () => {
    const first = inLockOrder([['lesson_progress', [{ id: 'b' }, { id: 'a' }]], ['course_enrollments', [{ id: '9' }]]], (row) => row.id);
    const second = inLockOrder([['course_enrollments', [{ id: '9' }]], ['lesson_progress', [{ id: 'a' }, { id: 'b' }]]], (row) => row.id);
    assert.deepEqual(first, second);
    assert.deepEqual(first.map(([table]) => table), ['course_enrollments', 'lesson_progress']);
    assert.deepEqual(first[1][1].map((row) => row.id), ['a', 'b']);
  });
});
