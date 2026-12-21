import { describe, it } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { forkUntilSleeping } from '@microeinhundert/test-kit';
import { Duration, Effect, Fiber } from 'effect';
import { TestClock } from 'effect/testing';

import { playwrightStep } from '#src/features/reference/lib/playwright-step.ts';
import { ReferencePageFailed, ReferencePageHung } from '#src/features/reference/model/reference-failures.ts';

/**
 * How long the steps of these tests may take.
 */
const DEADLINE = Duration.seconds(30);

/**
 * A promise that never settles, as a hook that hangs gives.
 */
const neverSettling = () => {
  return Promise.withResolvers<never>().promise;
};

describe('A step of Playwright', () => {
  it.effect('answers what the step resolves with', () => {
    return Effect.gen(function* () {
      const result = yield* playwrightStep(
        'report its renderer',
        () => {
          return Promise.resolve('ANGLE (Apple, ANGLE Metal Renderer: Apple M2 Max)');
        },
        DEADLINE,
      ).pipe(Effect.result);

      assertSuccess(result, 'ANGLE (Apple, ANGLE Metal Renderer: Apple M2 Max)');
    });
  });

  it.effect('fails with ReferencePageFailed, naming the step and Playwright’s reason, where it rejects', () => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(
        playwrightStep(
          'take a screenshot',
          () => {
            return Promise.reject(new Error('Target page, context or browser has been closed'));
          },
          DEADLINE,
        ),
      );

      deepStrictEqual(
        failure,
        ReferencePageFailed.make({
          message: 'The reference page could not take a screenshot: Target page, context or browser has been closed',
        }),
      );
    });
  });

  it.effect('fails with ReferencePageHung, naming the step and its deadline, where it never settles', () => {
    return Effect.gen(function* () {
      const fiber = yield* forkUntilSleeping(playwrightStep('draw view 2 at 17.109375 s', neverSettling, DEADLINE), DEADLINE);

      yield* TestClock.adjust(DEADLINE);

      const failure = yield* Effect.flip(Fiber.join(fiber));

      deepStrictEqual(
        failure,
        ReferencePageHung.make({
          message: 'The reference page did not draw view 2 at 17.109375 s within 30s: close other programs using the GPU and run it again.',
        }),
      );
    });
  });
});
