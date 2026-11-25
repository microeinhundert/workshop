import { assert, describe, it } from '@effect/vitest';
import { Record } from 'effect';

import { SPRING_PROPERTIES } from '#src/lib/motion.ts';

/**
 * A spring timing as CSS reads it in a transition or an animation: a duration in milliseconds, then a `linear()`
 * easing.
 */
const SPRING_TIMING_PATTERN = /^\d+ms linear\(.+\)$/u;

describe('Motion', () => {
  it('sets every spring preset on the document root as a timing a stylesheet can name', () => {
    assert.deepStrictEqual(Record.keys(SPRING_PROPERTIES), ['--spring-bouncy', '--spring-smooth', '--spring-snappy']);
    assert.isTrue(
      Record.every(SPRING_PROPERTIES, (timing) => {
        return SPRING_TIMING_PATTERN.test(timing);
      }),
    );
  });
});
