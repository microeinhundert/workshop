import { assert, describe, it } from '@effect/vitest';
import { Array, pipe, Record, String } from 'effect';

import { Springs } from '#src/primitives/motion/springs.ts';

/**
 * A spring timing as CSS reads it in a transition or an animation: a duration in milliseconds, then a `linear()`
 * easing that starts at 0 and settles at 1.
 */
const SPRING_TIMING_PATTERN = /^\d+ms linear\(0, .+, 1\)$/u;

/**
 * The timing of every spring, from the quickest to the slowest.
 */
const SPRINGS = [Springs.timing('snappy'), Springs.timing('bouncy'), Springs.timing('smooth')];

describe('Spring timings', () => {
  it('times each spring by how long it takes to settle', () => {
    const durations = pipe(
      SPRINGS,
      Array.map((spring) => {
        return spring.duration;
      }),
    );

    assert.deepStrictEqual(durations, [350, 550, 1050]);
  });

  it('lets only the bouncy spring overshoot its resting place', () => {
    const overshoots = pipe(
      SPRINGS,
      Array.map((spring) => {
        return pipe(spring.easing, String.includes(' 1.0'));
      }),
    );

    assert.deepStrictEqual(overshoots, [false, true, false]);
  });

  it('writes a spring as a duration and an easing CSS can follow a property with', () => {
    assert.strictEqual(Springs.css('snappy'), `350ms ${Springs.timing('snappy').easing}`);
  });

  it('sets every spring on the document root as a timing a stylesheet can name', () => {
    const properties = Springs.properties();

    assert.deepStrictEqual(Record.keys(properties), ['--spring-bouncy', '--spring-smooth', '--spring-snappy']);
    assert.isTrue(
      Record.every(properties, (timing) => {
        return SPRING_TIMING_PATTERN.test(timing);
      }),
    );
  });

  it('asks the viewer’s media whether to reduce motion', () => {
    assert.strictEqual(Springs.REDUCED_MOTION, '(prefers-reduced-motion: reduce)');
  });
});
