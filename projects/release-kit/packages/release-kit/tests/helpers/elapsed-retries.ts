import { Array, Deferred, Duration, Effect, Fiber, Function, Option } from 'effect';
import { TestClock } from 'effect/testing';

/**
 * How far the test clock moves per turn: a second, so that a retry starts on the second its pause ends and a case can
 * pin the pauses.
 */
const STEP = Duration.seconds(1);

/**
 * How long a turn lets real work (a scripted fetch's promise, a scripted process) settle before the clock moves.
 */
const SETTLE = Duration.millis(2);

/**
 * The most turns before the case gives up: past five tries of a request that times out, with their pauses.
 */
const TURNS = 400;

/**
 * Runs an effect on the test clock to its end, moving the clock past every pause of its retries: each turn lets the
 * effect's real work settle on the real clock, then moves the test clock a second.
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

/**
 * The seconds of the test clock at which the tries of a call started, as {@link withRetriesElapsed} moves it: the
 * transient schedule's tries start at 0, 2, 6, 14 and 30 seconds (pauses of 2, 4, 8 and 16 seconds).
 */
export const TRANSIENT_TRY_SECONDS = [0, 2, 6, 14, 30];

/**
 * The whole seconds from the first of the readings of the monotonic clock to each.
 */
export const secondsFromFirst = (readings: readonly bigint[]) => {
  const first = Option.getOrElse(Array.head(readings), Function.constant(0n));

  return Array.map(readings, (reading) => {
    return Math.floor(Duration.toSeconds(Duration.nanos(reading - first)));
  });
};
