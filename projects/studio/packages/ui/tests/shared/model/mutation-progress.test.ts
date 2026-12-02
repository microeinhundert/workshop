import { assert, describe, it } from '@effect/vitest';
import { assertNone, assertSome } from '@effect/vitest/utils';
import { Array } from 'effect';

import { BUSY, failedFor, IDLE, isBusy, progressFailure, withoutFailure } from '#src/shared/model/mutation-progress.ts';

describe('Mutation progress', () => {
  it('is busy only while a mutation is in flight', () => {
    assert.deepStrictEqual(Array.map([IDLE, BUSY, failedFor('Offline')], isBusy), [false, true, false]);
  });

  it('names the reason of a failed attempt, and none otherwise', () => {
    assertSome(progressFailure(failedFor('Offline')), 'Offline');
    assertNone(progressFailure(IDLE));
    assertNone(progressFailure(BUSY));
  });

  it('forgets a failure, leaving a mutation in flight busy', () => {
    assert.deepStrictEqual(Array.map([IDLE, BUSY, failedFor('Offline')], withoutFailure), [IDLE, BUSY, IDLE]);
  });
});
