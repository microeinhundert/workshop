import { assert, describe, it } from '@effect/vitest';
import { thrownText } from '@microeinhundert/effect-kit';
import { Duration, Effect } from 'effect';

import { inRealTime, REAL_WAIT_LIMIT } from '#src/shared/lib/real-time.ts';

/**
 * What Vitest gives a test that sets no timeout of its own.
 */
const VITEST_TIMEOUT = Duration.seconds(5);

/**
 * The defect of an exchange that hangs, bounded shortly, as text.
 */
const hanging = Effect.never.pipe(
  inRealTime('The exchange', Duration.millis(50)),
  Effect.as(''),
  Effect.catchDefect((cause) => {
    return Effect.succeed(thrownText(cause));
  }),
);

describe('inRealTime', () => {
  it.effect('gives what the exchange gives, on the real clock, which a test clock would hold still', () => {
    return Effect.gen(function* () {
      const answer = yield* Effect.sleep(Duration.millis(20)).pipe(Effect.as('answered'), inRealTime('The exchange'));

      assert.strictEqual(answer, 'answered');
    });
  });

  it.effect('fails the test with a defect that names an exchange that hangs and how long it had', () => {
    return Effect.gen(function* () {
      const defect = yield* hanging;

      assert.strictEqual(defect, 'The exchange did not end within 50ms of real time');
    });
  });

  it.live('bounds an exchange in a test without a test clock too', () => {
    return Effect.gen(function* () {
      const answer = yield* Effect.succeed('answered').pipe(inRealTime('The exchange'));
      const defect = yield* hanging;

      assert.deepStrictEqual([answer, defect], ['answered', 'The exchange did not end within 50ms of real time']);
    });
  });

  it('gives an exchange less time than Vitest gives a test by default, so the defect is what a reader sees', () => {
    assert.isTrue(Duration.isLessThan(REAL_WAIT_LIMIT, VITEST_TIMEOUT));
  });
});
