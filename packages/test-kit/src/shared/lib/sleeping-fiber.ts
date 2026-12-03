import { Array, Deferred, Duration, Effect, Function, type Latch, Tuple } from 'effect';
import { TestClock } from 'effect/testing';

/**
 * How many turns of the scheduler a sleep must stay pending before the effect counts as waiting on it: enough for the
 * fibers the effect runs beside it, such as the work a timeout bounds, to settle, so a timer of finished work does not
 * count.
 */
const SETTLING_TURNS = 16;

/**
 * How long, on the real clock, `forkUntilSleeping` waits for the timer before it fails the test, well within a test's
 * own timeout.
 */
const WAIT_LIMIT = Duration.seconds(10);

/**
 * The latches of every sleep pending on the test clock, each the `Latch` its fiber waits on.
 */
const pendingLatches = (clock: TestClock.TestClock) => {
  return Effect.sync(() => {
    return Array.map(clock.stateUnsafe().sleeps, Tuple.get(1));
  });
};

/**
 * Whether a sleep pending on the test clock ends no later than `within` from its current time and was not among the
 * `earlier` ones.
 */
const sleepsAnew = (clock: TestClock.TestClock, within: Duration.Duration, earlier: readonly Latch.Latch[]) => {
  return Effect.sync(() => {
    const { sleeps, timestamp } = clock.stateUnsafe();
    const deadline = timestamp + Duration.toMillis(within);

    return Array.some(sleeps, ([end, latch]) => {
      return end <= deadline && !Array.contains(earlier, latch);
    });
  });
};

/**
 * Forks an effect that runs on the test clock and gives its fiber once the effect waits on a timer, so a test moves the
 * clock only once the timer it moves past exists: a deadline that starts after real file-system or process work starts
 * at an unknown real time, and `TestClock.adjust` run before it moves past nothing. The effect waits on a timer once one
 * of its sleeps (no longer than `within`, when given) stays pending while the scheduler runs everything else it can; a
 * timer of work that finishes meanwhile does not count, but one of work that waits on real I/O does: where the effect
 * starts timers no longer than `within` for other work before the deadline's, a stand-in that signals when the
 * deadline's work starts stays the way to wait. The fiber is given at once when the effect ends first. When no such
 * timer is pending within `limit` on the real clock, the test fails with a defect naming the timer it waited for.
 *
 * The pending sleeps come from `TestClock.stateUnsafe()`, which lists every sleep on the test clock by its deadline and
 * the `Latch` its fiber waits on; a sleep already pending when the effect is forked belongs to other work and is left
 * out.
 */
export const forkUntilSleeping = Effect.fnUntraced(function* <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>, within: Duration.Duration = Duration.infinity, limit: Duration.Duration = WAIT_LIMIT) {
  const clock = yield* TestClock.testClockWith(Effect.succeed);
  const earlier = yield* pendingLatches(clock);
  const ended = yield* Deferred.make<void>();

  const fiber = yield* effect.pipe(Effect.ensuring(Deferred.succeed(ended, undefined)), Effect.forkChild);

  /**
   * Whether, after the scheduler ran everything else it could, the effect waits on a timer or has ended.
   */
  const settled = Effect.yieldNow.pipe(
    Effect.repeat({
      times: SETTLING_TURNS,
    }),
    Effect.andThen(
      Effect.zipWith(Deferred.isDone(ended), sleepsAnew(clock, within, earlier), (done, sleeping) => {
        return done || sleeping;
      }),
    ),
  );

  yield* Effect.repeat(settled, {
    until: Function.identity<boolean>,
  }).pipe(
    Effect.timeoutOrElse({
      duration: limit,
      orElse: () => {
        return Effect.die(`forkUntilSleeping: no sleep of at most ${Duration.format(within)} was pending after ${Duration.format(limit)} of real time`);
      },
    }),
    TestClock.withLive,
  );

  return fiber;
});
