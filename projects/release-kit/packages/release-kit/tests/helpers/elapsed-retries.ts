import { Deferred, Duration, Effect, Fiber } from 'effect';
import { TestClock } from 'effect/testing';

/**
 * How far the test clock moves per turn: past the longest pause of the transient schedule.
 */
const STEP = Duration.minutes(1);

/**
 * How long a turn lets real work (a scripted fetch's promise, a scripted process) settle before the clock moves.
 */
const SETTLE = Duration.millis(5);

/**
 * The most turns before the case gives up: far more than the transient schedule's tries.
 */
const TURNS = 50;

/**
 * Runs an effect on the test clock to its end, moving the clock past every pause of its retries: each turn lets the
 * effect's real work settle on the real clock, then moves the test clock a minute.
 */
export const withRetriesElapsed = Effect.fnUntraced(function* <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) {
  const done = yield* Deferred.make<void>();
  const fiber = yield* effect.pipe(Effect.ensuring(Deferred.succeed(done, undefined)), Effect.forkChild);

  const turn = Effect.sleep(SETTLE).pipe(TestClock.withLive, Effect.andThen(TestClock.adjust(STEP)));

  yield* Effect.repeat(turn, {
    times: TURNS,
    until: () => {
      return Deferred.isDone(done);
    },
  });

  return yield* Fiber.join(fiber);
});
