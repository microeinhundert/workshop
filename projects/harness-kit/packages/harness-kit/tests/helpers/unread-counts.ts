import { printing, type ProcessAnswer, scriptedSpawner, type StartedProcess } from '@microeinhundert/test-kit';
import { Array, Effect, Function, Ref } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * What a wrapper named `git` prints before the count it is asked for, so that the output is no count.
 */
export const BANNER = 'git-wrapper 2.1';

/**
 * Runs the effect with a git whose `rev-list --count` ends as given, printing {@link BANNER} unless told otherwise;
 * every other command runs for real.
 */
export const withUnreadCount = (answer: ProcessAnswer = printing(`${BANNER}\n`)) => {
  return Effect.fnUntraced(function* <Success, Failure, Requirements>(effect: Effect.Effect<Success, Failure, Requirements>) {
    const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    const started = yield* Ref.make<readonly StartedProcess[]>([]);
    const counting = scriptedSpawner(started, Function.constant(answer));

    const mixed = ChildProcessSpawner.make((command) => {
      if (ChildProcess.isStandardCommand(command) && Array.contains(command.args, '--count')) {
        return counting.spawn(command);
      }

      return childProcessSpawner.spawn(command);
    });

    return yield* effect.pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, mixed));
  });
};
