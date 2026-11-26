// @vitest-environment happy-dom
import { assert, describe, it } from '@effect/vitest';
import { MutableRef, Record } from 'effect';

import { enterPage, SPRING_PROPERTIES } from '#src/lib/motion.ts';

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

  it('fades and lifts each part of a page into place from the first frame', () => {
    const played = MutableRef.make<readonly PropertyIndexedKeyframes[]>([]);

    const part = {
      animate: (keyframes: PropertyIndexedKeyframes) => {
        MutableRef.update(played, (all) => {
          return [...all, keyframes];
        });
      },
    };

    enterPage([part, part]);

    const entrance = {
      opacity: [0, 1],
      transform: ['translateY(12px)', 'none'],
    };

    assert.deepStrictEqual(MutableRef.get(played), [entrance, entrance]);
  });
});
