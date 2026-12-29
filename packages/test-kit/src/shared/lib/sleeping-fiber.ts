import { Array, Context, Deferred, Duration, Effect, Equivalence, type Fiber, Function, Latch, MutableRef, Option, pipe, Predicate, type Supervisor, Tuple } from 'effect';
import { TestClock } from 'effect/testing';

import { REAL_WAIT_LIMIT } from '#src/shared/lib/real-time.ts';

/**
 * How many turns of the scheduler a wait lets pass before each look at the effect's sleeps: enough for the fibers the
 * effect runs beside it, such as the work a timeout bounds, to settle in most cases. It is a number of turns and no
 * proof that the work is done, so a timer opened just before the look counts.
 */
const SETTLING_TURNS = 16;

/**
 * A test clock sleep a fiber of the effect waited on: its latch, and the times of the test clock it was opened
 * at and ends at, in milliseconds. Its length stays the time between them however far the clock moves meanwhile.
 */
interface OpenedSleep {
  readonly end: number;
  readonly latch: Latch.Latch;
  readonly openedAt: number;
}

/**
 * A fiber of the effect and the test clock sleep it waits on.
 */
type BlockedFiber = readonly [fiber: Fiber.Fiber<unknown, unknown>, sleep: OpenedSleep];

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
  /**
   * The sleeps it waited on since the last wait, and those that were pending then, for a failure to name.
   */
  readonly seen: MutableRef.MutableRef<readonly OpenedSleep[]>;
}

/**
 * Whether a latch is one of some latches.
 */
const isAmong = Array.containsWith(Equivalence.strictEqual<Latch.Latch>());

/**
 * The sleeps the effect waits on now.
 */
const pendingSleeps = ({ blocked }: SleepWatch) => {
  return Array.map(MutableRef.get(blocked), Tuple.get(1));
};

/**
 * The latch of a sleep.
 */
const latchOf = ({ latch }: OpenedSleep) => {
  return latch;
};

/**
 * Makes every sleep the effect waits on now too old for the next wait.
 */
const outdateSleeps = (watch: SleepWatch) => {
  MutableRef.set(watch.older, Array.map(pendingSleeps(watch), latchOf));
};

/**
 * The test clock sleep of a latch a fiber begins to wait on, none where the latch is another one's. The clock opens
 * the sleep in the turn the fiber begins to wait, so its time now is when the sleep was opened.
 */
const openedSleep = (clock: TestClock.TestClock, latch: Latch.Latch) => {
  const { sleeps, timestamp } = clock.stateUnsafe();

  return pipe(
    Array.findFirst(sleeps, ([, sleeping]) => {
      return sleeping === latch;
    }),
    Option.map(([end]): OpenedSleep => {
      return {
        end,
        latch,
        openedAt: timestamp,
      };
    }),
  );
};

/**
 * Notes what a fiber of the effect begins to wait on, where that is a test clock sleep.
 */
const noteSleep = (clock: TestClock.TestClock, { blocked, seen }: SleepWatch): Supervisor.Supervisor['onBlock'] => {
  return (fiber, blockedOn) => {
    const opened = Option.flatMap(Option.liftPredicate(blockedOn, Latch.isLatch), (latch) => {
      return openedSleep(clock, latch);
    });

    if (Option.isSome(opened)) {
      MutableRef.update(blocked, Array.append<BlockedFiber>([fiber, opened.value]));
      MutableRef.update(seen, Array.append(opened.value));
    }
  };
};

/**
 * A Supervisor that keeps in `blocked` each fiber of the effect that waits on a test clock sleep, with that sleep,
 * until the fiber leaves the wait, and in `seen` every such sleep. The first fiber the clock wakes after a wait
 * outdates every other sleep of the effect: what the test waits for next is a sleep from after that.
 */
const sleepWatcher = (clock: TestClock.TestClock, watch: SleepWatch): Supervisor.Supervisor => {
  const { blocked, isWoken } = watch;

  return {
    onBlock: noteSleep(clock, watch),
    onEnd: Function.constVoid,
    onStart: Function.constVoid,
    onUnblock: (fiber) => {
      // An open latch is a sleep the clock ended; one the effect gave up, as a timeout that was in time, stays shut.
      const wokenByClock = Array.some(MutableRef.get(blocked), ([waiting, { latch }]) => {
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
 * What a wait for a sleep looks for: how long the sleep was when the effect opened it, how long the wait may take on
 * the real clock, and how its defect begins, which names the caller and the kind of sleep it misses.
 */
interface SleepWait {
  readonly length: Duration.Duration;
  readonly limit: Duration.Duration;
  readonly missing: string;
}

/**
 * The watch of the effect a fiber runs, which `forkUntilSleeping` gives the fiber
 * it forks and {@link untilSleeping} reads back from it; none for any other fiber.
 */
const CurrentSleepWatch = Context.Reference<Option.Option<SleepWatch>>('@microeinhundert/test-kit/shared/lib/sleeping-fiber/CurrentSleepWatch', {
  defaultValue: Option.none,
});

/**
 * Whether a fiber of the effect waits on a test clock sleep of the given length that is not too old.
 */
const sleepsFor = (length: Duration.Duration, watch: SleepWatch) => {
  return Effect.sync(() => {
    const older = MutableRef.get(watch.older);

    return Array.some(pendingSleeps(watch), ({ end, latch, openedAt }) => {
      // The sum the clock makes: the difference of the two times would be off for a part of a millisecond.
      return openedAt + Duration.toMillis(length) === end && !isAmong(older, latch);
    });
  });
};

/**
 * What became of a sleep: `pending`, `ended` where the clock ended it or the effect
 * gave it up, or `opened before` where it is pending but too old for this wait.
 */
const stateOf = (watch: SleepWatch, latch: Latch.Latch) => {
  if (!isAmong(Array.map(pendingSleeps(watch), latchOf), latch)) {
    return 'ended';
  }

  if (isAmong(MutableRef.get(watch.older), latch)) {
    return 'opened before';
  }

  return 'pending';
};

/**
 * The sleeps the effect waited on since the last wait, in words, each length and state once: a reader sees from them
 * which one the test should name, or that the effect never came to its own.
 */
const seenInWords = (watch: SleepWatch) => {
  const seen = Array.map(MutableRef.get(watch.seen), ({ end, latch, openedAt }) => {
    return `${Duration.format(Duration.millis(end - openedAt))} (${stateOf(watch, latch)})`;
  });

  if (!Array.isReadonlyArrayNonEmpty(seen)) {
    return 'it saw none';
  }

  return `it saw ${Array.join(Array.dedupe(seen), ', ')}`;
};

/**
 * Waits until the watched effect waits on a timer of exactly `length` that is not too old,
 * or has ended, looking each time the scheduler took {@link SETTLING_TURNS} turns; a defect
 * that names the caller, the timer and those it saw instead where neither comes within
 * `limit` on the real clock. Every sleep pending as it returns is too old for the next wait.
 */
const awaitSleep = Effect.fnUntraced(function* (watch: SleepWatch, { length, limit, missing }: SleepWait) {
  const settled = Effect.yieldNow.pipe(
    Effect.repeat({
      times: SETTLING_TURNS,
    }),
    Effect.andThen(
      Effect.zipWith(Deferred.isDone(watch.ended), sleepsFor(length, watch), (done, sleeping) => {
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
        return Effect.die(`${missing} of ${Duration.format(length)} was pending after ${Duration.format(limit)} of real time; ${seenInWords(watch)}`);
      },
    }),
    TestClock.withLive,
  );

  yield* Effect.sync(() => {
    outdateSleeps(watch);
    MutableRef.set(watch.isWoken, false);
    MutableRef.set(watch.seen, pendingSleeps(watch));
  });
});

/**
 * Forks an effect that runs on the test clock and gives its fiber once the effect waits on a timer of exactly `length`,
 * so a test moves the clock only once the timer it moves past exists: a deadline that starts after real file-system or
 * process work starts at an unknown real time, and `TestClock.adjust` run before it moves past nothing. The length is
 * the one the timer had when the effect opened it, and any other timer, such as the shorter deadline of a step before,
 * is waited past. It looks at the effect's sleeps after every few turns of the scheduler (`SETTLING_TURNS`), until
 * `limit` has passed. The fiber is given at once when the effect ends first. When no such timer is pending within
 * `limit` on the real clock, the test fails with a defect naming the timer it waited for and those it saw.
 *
 * It cannot tell two timers of one length apart, and a pending deadline does not tell how far the work under it is: the
 * deadline is there as soon as that work first waits, which may be for a file it reads, long before the step the test
 * means. A test of what happens to that step also waits for a stand-in to say that it runs (`startSignal`).
 *
 * The effect runs under a Supervisor that records the latch each of its fibers waits on, and `TestClock.stateUnsafe()`
 * lists every sleep on the test clock by its deadline and latch, so a sleep counts only when a fiber of the effect
 * waits on it; a sleep of other work on the same clock, before or during the wait, is left out. An effect that sleeps
 * again once the clock woke it is waited for again with {@link untilSleeping}.
 */
export const forkUntilSleeping = Effect.fnUntraced(function* <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>, length: Duration.Duration, limit: Duration.Duration = REAL_WAIT_LIMIT) {
  const clock = yield* TestClock.testClockWith(Effect.succeed);

  const watch: SleepWatch = {
    blocked: MutableRef.make<readonly BlockedFiber[]>([]),
    ended: yield* Deferred.make<void>(),
    isWoken: MutableRef.make(false),
    older: MutableRef.make<readonly Latch.Latch[]>([]),
    seen: MutableRef.make<readonly OpenedSleep[]>([]),
  };

  const fiber = yield* effect.pipe(Effect.ensuring(Deferred.succeed(watch.ended, undefined)), Effect.withSupervisor(sleepWatcher(clock, watch)), Effect.forkChild, Effect.provideService(CurrentSleepWatch, Option.some(watch)));

  yield* awaitSleep(watch, {
    length,
    limit,
    missing: 'forkUntilSleeping: no sleep',
  });

  return fiber;
});

/**
 * Waits until an effect {@link forkUntilSleeping} forked sleeps again, given its fiber: a fiber the test clock woke may
 * do real file-system or process work before its next timer, and a second `TestClock.adjust` run before that timer
 * exists moves past nothing, so the test hangs. Awaited between the two, it returns once the effect waits on a new
 * timer of exactly `length`, or has ended, on the same check and with the same limits as the fork's own wait. A timer
 * is new where the effect opened it since the last wait and, once the clock woke the effect, after that first waking:
 * an older one, such as the timer of a step beside the work the clock woke, says nothing of that work and does not
 * count, though it is as long. A running fiber forked otherwise is a defect, since its timers cannot be told from those
 * of other work on the clock; one that has ended keeps no trace of who forked it, and has no timers to tell apart.
 */
export const untilSleeping = Effect.fnUntraced(function* (fiber: Fiber.Fiber<unknown, unknown>, length: Duration.Duration, limit: Duration.Duration = REAL_WAIT_LIMIT) {
  if (Predicate.isNotUndefined(fiber.pollUnsafe())) {
    return;
  }

  const watch = fiber.getRef(CurrentSleepWatch);

  if (Option.isNone(watch)) {
    return yield* Effect.die('untilSleeping: the fiber was not forked by forkUntilSleeping, so its timers cannot be told apart');
  }

  yield* awaitSleep(watch.value, {
    length,
    limit,
    missing: 'untilSleeping: no new sleep',
  });
});
