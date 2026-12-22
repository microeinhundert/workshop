import { hangingSpawner, printing, type ProcessAnswer, scriptedSpawner, type StartedProcess } from '@microeinhundert/test-kit';
import { Array, Deferred, type Duration, Effect, Fiber, Function, Ref } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { TestClock } from 'effect/testing';

/**
 * What a wrapper named `git` prints before the count it is asked for, so that the output is no count.
 */
export const BANNER = 'git-wrapper 2.1';

/**
 * How many turns of the scheduler pass between the start of a count that hangs and the move of the clock, so that the
 * deadline of the count, which may start just after the command does, has started.
 */
const SETTLING_TURNS = 16;

/**
 * Runs the effect with the given spawner for git's `rev-list --count`; every other command runs for real.
 */
const countingWith = (counting: ChildProcessSpawner.ChildProcessSpawner['Service']) => {
  return Effect.fnUntraced(function* <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>) {
    const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

    const mixed = ChildProcessSpawner.make((command) => {
      if (ChildProcess.isStandardCommand(command) && Array.contains(command.args, '--count')) {
        return counting.spawn(command);
      }

      return childProcessSpawner.spawn(command);
    });

    return yield* effect.pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, mixed));
  });
};

/**
 * Runs the effect with a git whose `rev-list --count` ends as given, printing {@link BANNER} unless told otherwise.
 */
export const withUnreadCount = (answer: ProcessAnswer = printing(`${BANNER}\n`)) => {
  return Effect.fnUntraced(function* <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>) {
    const started = yield* Ref.make<readonly StartedProcess[]>([]);

    return yield* countingWith(scriptedSpawner(started, Function.constant(answer)))(effect);
  });
};

/**
 * Runs the effect with a git whose `rev-list --count` never ends, and moves the clock to the given deadline of the
 * count once it runs, no further: the deadline of the real git command that follows starts there.
 */
export const withHangingCount = (deadline: Duration.Duration) => {
  return Effect.fnUntraced(function* <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>) {
    const asked = yield* Deferred.make<void>();

    const counting = ChildProcessSpawner.make((command) => {
      return Effect.andThen(Deferred.succeed(asked, undefined), hangingSpawner.spawn(command));
    });

    const fiber = yield* Effect.forkChild(countingWith(counting)(effect));

    yield* Deferred.await(asked);
    yield* Effect.repeat(Effect.yieldNow, {
      times: SETTLING_TURNS,
    });
    yield* TestClock.adjust(deadline);

    return yield* Fiber.join(fiber);
  });
};

/**
 * Runs the effect with a git that must not be asked for a count: it dies where it is.
 */
export const withoutCount = countingWith(
  ChildProcessSpawner.make(() => {
    return Effect.die('git was asked for a count nobody reads');
  }),
);
