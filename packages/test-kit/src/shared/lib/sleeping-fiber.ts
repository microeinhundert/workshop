import { Array, Context, Deferred, Duration, Effect, Equivalence, type Fiber, Function, Latch, MutableRef, Option, type Supervisor, Tuple } from 'effect';
import { TestClock } from 'effect/testing';

/**
 * How many turns of the scheduler a wait lets pass before each look at the effect's sleeps: enough for the fibers the
 * effect runs beside it, such as the work a timeout bounds, to settle in most cases. It is a number of turns and no
 * proof that the work is done, so a timer opened just before the look counts.
 */
const SETTLING_TURNS = 16;

/**
 * How long, on the real clock, a wait looks for the timer before it fails the test: less than the five seconds Vitest
 * gives a test by default, so that a reader sees the defect, which names the timer, and not a bare timeout.
 */
const WAIT_LIMIT = Duration.seconds(4);

/**
 * A fiber of the effect and the latch of the test clock sleep it waits on.
 */
type BlockedFiber = readonly [fiber: Fiber.Fiber<unknown, unknown>, latch: Latch.Latch];

/**
 * What is watched of an effect `forkUntilSleeping` forked.
 */
interface SleepWatch {
  /**
   * Its fibers that wait on a test clock sleep.
   */
  readonly blocked: MutableRef.MutableRef<readonly BlockedFiber[]>;
  readonly ended: Deferred.Deferred<void>;
  /**
   * Whether the clock woke a fiber of it since the last wait.
   */
  readonly isWoken: MutableRef.MutableRef<boolean>;
  /**
   * The sleeps that are too old for the next wait.
   */
  readonly older: MutableRef.MutableRef<readonly Latch.Latch[]>;
}

/**
 * Whether a latch is one of some latches.
 */
const isAmong = Array.containsWith(Equivalence.strictEqual<Latch.Latch>());

/**
 * Makes every sleep the effect waits on now too old for the next wait.
 */
const outdateSleeps = ({ blocked, older }: SleepWatch) => {
  MutableRef.set(older, Array.map(MutableRef.get(blocked), Tuple.get(1)));
};

/**
 * Whether a latch is that of a sleep pending on the test clock.
 */
const isPendingSleep = (clock: TestClock.TestClock, latch: Latch.Latch) => {
  return isAmong(Array.map(clock.stateUnsafe().sleeps, Tuple.get(1)), latch);
};

/**
 * A Supervisor that keeps in `blocked` each fiber of the effect that waits on a test clock sleep, with that sleep's
 * latch, until the fiber leaves the wait. The first fiber the clock wakes after a wait outdates every other sleep of
 * the effect: what the test waits for next is a sleep from after that.
 */
const sleepWatcher = (clock: TestClock.TestClock, watch: SleepWatch): Supervisor.Supervisor => {
  const { blocked, isWoken } = watch;

  return {
    onBlock: (fiber, blockedOn) => {
      if (Latch.isLatch(blockedOn) && isPendingSleep(clock, blockedOn)) {
        MutableRef.update(blocked, Array.append<BlockedFiber>([fiber, blockedOn]));
      }
    },
    onEnd: Function.constVoid,
    onStart: Function.constVoid,
    onUnblock: (fiber) => {
      // An open latch is a sleep the clock ended; one the effect gave up, as a timeout that was in time, stays shut.
      const wokenByClock = Array.some(MutableRef.get(blocked), ([waiting, latch]) => {
        return waiting === fiber && latch.isOpen();
      });

      MutableRef.update(
        blocked,
        Array.filter(([waiting]) => {
          return waiting !== fiber;
        }),
      );

      if (wokenByClock && !MutableRef.get(isWoken)) {
        outdateSleeps(watch);
        MutableRef.set(isWoken, true);
      }
    },
  };
};

/**
 * What a wait for a sleep looks for: how long the sleep may take on the test clock, how long the wait may take on the
 * real one, and how its defect begins, which names the caller and the kind of sleep it misses.
 */
interface SleepWait {
  readonly limit: Duration.Duration;
  readonly missing: string;
  readonly within: Duration.Duration;
}

/**
 * The watch of the effect a fiber runs, which `forkUntilSleeping` gives the fiber it forks and {@link untilSleeping}
 * reads back from it; none for any other fiber.
 */
const CurrentSleepWatch = Context.Reference<Option.Option<SleepWatch>>('@microeinhundert/test-kit/shared/lib/sleeping-fiber/CurrentSleepWatch', {
  defaultValue: Option.none,
});

/**
 * Whether a fiber of the effect waits on a test clock sleep that ends no later than `within` from the clock's current
 * time and is not too old.
 */
const sleepsWithin = (clock: TestClock.TestClock, within: Duration.Duration, { blocked, older }: SleepWatch) => {
  return Effect.sync(() => {
    const { sleeps, timestamp } = clock.stateUnsafe();
    const deadline = timestamp + Duration.toMillis(within);
    const latches = Array.map(MutableRef.get(blocked), Tuple.get(1));
    const newer = Array.differenceWith(Equivalence.strictEqual<Latch.Latch>())(latches, MutableRef.get(older));

    return Array.some(sleeps, ([end, latch]) => {
      return end <= deadline && isAmong(newer, latch);
    });
  });
};

/**
 * Waits until the watched effect waits on a timer no longer than `within` that is not too old, or has ended, looking
 * each time the scheduler took {@link SETTLING_TURNS} turns; a defect that names the caller and the timer where neither
 * comes within `limit` on the real clock. Every sleep pending as it returns is too old for the next wait.
 */
const awaitSleep = Effect.fnUntraced(function* (watch: SleepWatch, { limit, missing, within }: SleepWait) {
  const clock = yield* TestClock.testClockWith(Effect.succeed);

  const settled = Effect.yieldNow.pipe(
    Effect.repeat({
      times: SETTLING_TURNS,
    }),
    Effect.andThen(
      Effect.zipWith(Deferred.isDone(watch.ended), sleepsWithin(clock, within, watch), (done, sleeping) => {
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
        return Effect.die(`${missing} of at most ${Duration.format(within)} was pending after ${Duration.format(limit)} of real time`);
      },
    }),
    TestClock.withLive,
  );

  yield* Effect.sync(() => {
    outdateSleeps(watch);
    MutableRef.set(watch.isWoken, false);
  });
});

/**
 * Forks an effect that runs on the test clock and gives its fiber once the effect waits on a timer, so a test moves the
 * clock only once the timer it moves past exists: a deadline that starts after real file-system or process work starts
 * at an unknown real time, and `TestClock.adjust` run before it moves past nothing. The check lets the scheduler take
 * a fixed number of turns (`SETTLING_TURNS`), then looks once at the effect's sleeps: the effect counts as waiting on a
 * timer when a fiber of it waits on a sleep (no longer than `within`, when given) at that moment, and the check runs
 * again after another round of turns when none does. It does not tell finished work from pending work: a timer that
 * work opened just before the look counts, and so does the timer of work that waits on real I/O. Where the effect
 * starts timers no longer than `within` for other work before the deadline's, a stand-in that signals when the
 * deadline's work starts stays the way to wait. The fiber is given at once when the effect ends first. When no such
 * timer is pending within `limit` on the real clock, the test fails with a defect naming the timer it waited for.
 *
 * The effect runs under a Supervisor that records the latch each of its fibers waits on, and `TestClock.stateUnsafe()`
 * lists every sleep on the test clock by its deadline and latch, so a sleep counts only when a fiber of the effect
 * waits on it; a sleep of other work on the same clock, before or during the wait, is left out. An effect that sleeps
 * again once the clock woke it is waited for again with {@link untilSleeping}.
 */
export const forkUntilSleeping = Effect.fnUntraced(function* <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>, within: Duration.Duration = Duration.infinity, limit: Duration.Duration = WAIT_LIMIT) {
  const clock = yield* TestClock.testClockWith(Effect.succeed);

  const watch: SleepWatch = {
    blocked: MutableRef.make<readonly BlockedFiber[]>([]),
    ended: yield* Deferred.make<void>(),
    isWoken: MutableRef.make(false),
    older: MutableRef.make<readonly Latch.Latch[]>([]),
  };

  const fiber = yield* effect.pipe(Effect.ensuring(Deferred.succeed(watch.ended, undefined)), Effect.withSupervisor(sleepWatcher(clock, watch)), Effect.forkChild, Effect.provideService(CurrentSleepWatch, Option.some(watch)));

  yield* awaitSleep(watch, {
    limit,
    missing: 'forkUntilSleeping: no sleep',
    within,
  });

  return fiber;
});

/**
 * Waits until an effect {@link forkUntilSleeping} forked sleeps again, given its fiber: a fiber the test clock woke may
 * do real file-system or process work before its next timer, and a second `TestClock.adjust` run before that timer
 * exists moves past nothing, so the test hangs. Awaited between the two, it returns once the effect waits on a new
 * timer no longer than `within`, or has ended, on the same check and with the same limits as the fork's own wait. A
 * timer is new where the effect opened it after the clock first woke it since the last wait: an older one, such as a
 * deadline around the work with little time left, says nothing of the work the clock woke and does not count. A shorter
 * new timer than the one meant does count, so a test that expects one moves past it first. A fiber forked otherwise is
 * a defect, since its timers cannot be told from those of other work on the clock.
 */
export const untilSleeping = Effect.fnUntraced(function* (fiber: Fiber.Fiber<unknown, unknown>, within: Duration.Duration = Duration.infinity, limit: Duration.Duration = WAIT_LIMIT) {
  const watch = fiber.getRef(CurrentSleepWatch);

  if (Option.isNone(watch)) {
    return yield* Effect.die('untilSleeping: the fiber was not forked by forkUntilSleeping, so its timers cannot be told apart');
  }

  yield* awaitSleep(watch.value, {
    limit,
    missing: 'untilSleeping: no new sleep',
    within,
  });
});
