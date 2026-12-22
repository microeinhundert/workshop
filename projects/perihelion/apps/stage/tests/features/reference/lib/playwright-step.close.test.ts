import { assert, layer } from '@effect/vitest';
import { forkUnawaited, forkUntilSleeping, inRealTime, structuredLogs } from '@microeinhundert/test-kit';
import { Duration, Effect, Fiber } from 'effect';
import { TestClock, TestConsole } from 'effect/testing';

import { playwrightClose } from '#src/features/reference/lib/playwright-step.ts';

/**
 * How long the closes of these tests may take.
 */
const DEADLINE = Duration.seconds(30);

/**
 * The log of a close that did not end, for the reason.
 */
const unclosed = (reason: string) => {
  return {
    annotations: {
      reason,
    },
    message: 'reference_page_unclosed',
  };
};

// A test console per case, so each reads only what its own close logged.
layer(structuredLogs, {
  buildPerTest: true,
})('A close of Playwright', (it) => {
  it.effect('logs nothing where it closes', () => {
    return Effect.gen(function* () {
      yield* playwrightClose(() => {
        return Promise.resolve();
      }, DEADLINE);

      const logged = yield* TestConsole.logLines;

      assert.deepStrictEqual(logged, []);
    });
  });

  it.effect('fails nothing where it is refused, and logs why', () => {
    return Effect.gen(function* () {
      yield* playwrightClose(() => {
        return Promise.reject(new Error('Target closed'));
      }, DEADLINE);

      const logged = yield* TestConsole.logLines;

      assert.deepStrictEqual(logged, [unclosed('The reference page could not close: Target closed')]);
    });
  });

  it.effect('ends at its deadline where it hangs, also as the release of a scope, which nothing interrupts, and logs so', () => {
    return Effect.gen(function* () {
      const opened = Effect.acquireRelease(Effect.void, () => {
        return playwrightClose(() => {
          return Promise.withResolvers<never>().promise;
        }, DEADLINE);
      });

      // A close that never ended would hold the fiber that forked it, so that is not the test's own.
      const closed = yield* forkUnawaited(
        Effect.gen(function* () {
          const fiber = yield* forkUntilSleeping(Effect.scoped(opened), DEADLINE);

          yield* TestClock.adjust(DEADLINE);
          yield* Fiber.join(fiber);
        }),
      );

      yield* Fiber.join(closed).pipe(inRealTime('The close', Duration.seconds(3)));

      const logged = yield* TestConsole.logLines;

      assert.deepStrictEqual(logged, [unclosed('The reference page did not close within 30s: close other programs using the GPU and run it again.')]);
    });
  });
});
