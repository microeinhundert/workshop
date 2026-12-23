import { assert, it } from '@effect/vitest';
import { Array, Duration, Effect, Fiber, Inspectable, Logger, MutableRef, PlatformError, References } from 'effect';
import { TestClock } from 'effect/testing';

import { sweepWithinDeadline } from '#src/shared/lib/bounded-sweep.ts';

/**
 * What one logged line says of a sweep's end.
 */
interface LoggedEnd {
  /**
   * What the sweep removed, where it finished.
   */
  readonly outcome: unknown;

  /**
   * Why the sweep removed nothing, where it did not finish.
   */
  readonly problem: unknown;
}

/**
 * A sweep that fails: a folder that cannot be listed.
 */
const withoutFolder = Effect.failSync(() => {
  return PlatformError.badArgument({
    description: 'no folder',
    method: 'readDirectory',
    module: 'FileSystem',
  });
});

/**
 * Runs a sweep as housekeeping under the event `swept`; what every line it logged says of its end.
 */
const loggedBy = Effect.fn('loggedBy')(function* (sweep: Effect.Effect<number, PlatformError.PlatformError>) {
  const lines = MutableRef.make(Array.empty<LoggedEnd>());

  const collector = Logger.make((options: Logger.Options<unknown>) => {
    const annotations = options.fiber.getRef(References.CurrentLogAnnotations);

    MutableRef.update(
      lines,
      Array.append<LoggedEnd>({
        outcome: annotations.outcome,
        problem: annotations.problem,
      }),
    );
  });

  const fiber = yield* sweepWithinDeadline(Effect.logDebug('swept'), sweep).pipe(Effect.withLogger(collector), Effect.provideService(References.MinimumLogLevel, 'Debug'), Effect.forkChild);
  yield* TestClock.adjust(Duration.seconds(3));
  yield* Fiber.join(fiber);

  return MutableRef.get(lines);
});

it.effect('logs what a sweep removed', () => {
  return Effect.gen(function* () {
    const logged = yield* loggedBy(Effect.succeed(3));

    assert.deepStrictEqual(logged, [
      {
        outcome: 'removed 3',
        problem: undefined,
      },
    ]);
  });
});

it.effect('drops a sweep that fails, one that dies and one that outlasts two seconds, each with its problem logged', () => {
  return Effect.gen(function* () {
    const failed = yield* loggedBy(withoutFolder);
    const died = yield* loggedBy(Effect.die(new TypeError('a bug')));
    const late = yield* loggedBy(Effect.never);

    const failures = Array.map(failed, (line) => {
      return Inspectable.toStringUnknown(line.problem);
    });

    assert.lengthOf(failures, 1);
    assert.include(String(failures), 'FileSystem.readDirectory: no folder');
    assert.deepStrictEqual(died, [
      {
        outcome: undefined,
        problem: 'TypeError: a bug',
      },
    ]);
    assert.deepStrictEqual(late, [
      {
        outcome: undefined,
        problem: 'not finished within 2s',
      },
    ]);
  });
});
