import { assert, it } from '@effect/vitest';
import { Duration, Effect, Fiber, Logger, Ref, References } from 'effect';
import { TestClock } from 'effect/testing';

import { sweepWithinDeadline } from '#src/shared/lib/bounded-sweep.ts';

/**
 * Runs a sweep as housekeeping under the event `swept`; the annotations of every line it logged.
 */
const loggedBy = Effect.fn('loggedBy')(function* (sweep: Effect.Effect<number, Error>) {
  const lines = yield* Ref.make<readonly { readonly [Key in string]: unknown }[]>([]);

  const collector = Logger.make((options: Logger.Options<unknown>) => {
    Effect.runSync(
      Ref.update(lines, (logged) => {
        return [...logged, options.fiber.getRef(References.CurrentLogAnnotations)];
      }),
    );
  });

  const fiber = yield* sweepWithinDeadline('swept', sweep).pipe(Effect.withLogger(collector), Effect.provideService(References.MinimumLogLevel, 'Debug'), Effect.forkChild);
  yield* TestClock.adjust(Duration.seconds(3));
  yield* Fiber.join(fiber);

  return yield* Ref.get(lines);
});

it.effect('logs what a sweep removed', () => {
  return Effect.gen(function* () {
    const logged = yield* loggedBy(Effect.succeed(3));

    assert.deepStrictEqual(logged, [
      {
        outcome: 'removed 3',
      },
    ]);
  });
});

it.effect('drops a sweep that fails, one that dies and one that outlasts two seconds, each with its problem logged', () => {
  return Effect.gen(function* () {
    const failed = yield* loggedBy(Effect.fail(new Error('no folder')));
    const died = yield* loggedBy(Effect.die(new Error('a bug')));
    const late = yield* loggedBy(Effect.never);

    assert.deepStrictEqual(failed, [
      {
        problem: 'Error: no folder',
      },
    ]);
    assert.deepStrictEqual(died, [
      {
        problem: 'Error: a bug',
      },
    ]);
    assert.deepStrictEqual(late, [
      {
        problem: 'not finished within 2s',
      },
    ]);
  });
});
