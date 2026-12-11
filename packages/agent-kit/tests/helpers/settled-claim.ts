import { forkUntilSleeping } from '@microeinhundert/test-kit/shared/lib/sleeping-fiber.ts';
import { DateTime, Effect, Fiber } from 'effect';
import { TestClock } from 'effect/testing';

import { claimTask, SETTLE_DELAY } from '#src/features/claim/api/claim-task.ts';
import { ISSUE, REPOSITORY } from '#tests/helpers/fake-paths.ts';
import { NOON } from '#tests/helpers/times.ts';

/**
 * Sets the test clock to noon.
 */
export const atNoon = TestClock.setTime(NOON.pipe(DateTime.toEpochMillis));

/**
 * A run's claim attempt on the fake issue, carried through its settle delay on the test clock.
 */
export const claimAs = Effect.fnUntraced(function* (run: string, ttlMinutes?: number) {
  const fiber = yield* forkUntilSleeping(
    claimTask({
      issue: ISSUE,
      repository: REPOSITORY,
      run,
      ttlMinutes: ttlMinutes ?? 120,
    }),
    SETTLE_DELAY,
  );

  yield* TestClock.adjust(SETTLE_DELAY);

  return yield* Fiber.join(fiber);
});
