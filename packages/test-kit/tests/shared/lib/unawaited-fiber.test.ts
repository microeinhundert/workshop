import { assert, describe, it } from '@effect/vitest';
import { thrownText } from '@microeinhundert/effect-kit';
import { Deferred, Duration, Effect, Exit, Fiber } from 'effect';

import { inRealTime } from '#src/shared/lib/real-time.ts';
import { forkUnawaited } from '#src/shared/lib/unawaited-fiber.ts';

describe('forkUnawaited', () => {
  it.effect('lets a test end with the defect of a bounded interruption, though the fiber cannot be interrupted', () => {
    return Effect.gen(function* () {
      const defect = yield* Effect.gen(function* () {
        const started = yield* Deferred.make<void>();
        const fiber = yield* forkUnawaited(Deferred.succeed(started, undefined).pipe(Effect.andThen(Effect.never), Effect.uninterruptible));

        yield* Deferred.await(started);
        yield* Fiber.interrupt(fiber).pipe(inRealTime('The interruption', Duration.millis(50)));

        return '';
      }).pipe(
        Effect.catchDefect((cause) => {
          return Effect.succeed(thrownText(cause));
        }),
      );

      assert.strictEqual(defect, 'The interruption did not end within 50ms of real time');
    });
  });

  it.effect('interrupts the fiber as its scope ends, where the test did not', () => {
    return Effect.gen(function* () {
      const fiber = yield* Effect.scoped(forkUnawaited(Effect.never));
      const exit = yield* Fiber.await(fiber).pipe(inRealTime('The end of the fiber'));

      assert.isTrue(Exit.hasInterrupts(exit));
    });
  });
});
