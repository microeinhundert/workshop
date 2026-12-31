import { assert, describe, it } from '@effect/vitest';
import { MutableRef } from 'effect';

import { hasPassed } from '#src/shared/lib/story-outcome.ts';

/**
 * How the test of a story stands.
 */
type Outcome = NonNullable<Parameters<typeof hasPassed>[0]['result']>;

/**
 * The test of a story that has passed so far.
 */
const PASSED: Outcome = {
  startTime: 0,
  state: 'run',
};

/**
 * The test of a story that has failed.
 */
const FAILED: Outcome = {
  startTime: 0,
  state: 'fail',
};

describe('Story outcome', () => {
  it('tells a story that has passed from one that has failed, one after the other', () => {
    const passed = hasPassed({
      result: PASSED,
    });

    const failed = hasPassed({
      result: FAILED,
    });

    assert.isTrue(passed);
    assert.isFalse(failed);
  });

  it('holds that a story has passed where a check fails its test afterwards', () => {
    const now = MutableRef.make(PASSED);

    const checked = {
      get result() {
        return MutableRef.get(now);
      },
    };

    const before = hasPassed(checked);

    MutableRef.set(now, FAILED);

    assert.deepStrictEqual([before, hasPassed(checked)], [true, true]);
  });
});
