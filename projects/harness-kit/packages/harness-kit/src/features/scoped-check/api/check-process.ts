import { type Deadline, runBoundedProcess, timeLeft } from '@microeinhundert/effect-kit';
import { Duration, Effect, Function, Option } from 'effect';
import type { ChildProcess } from 'effect/process';

/**
 * Runs a command of a stop check in the time left until the check's deadline, which its commands share, and gives how
 * it ended; none where it did not end in that time, and where none was left, in which case it is not started, since a
 * deadline of zero may start a command before it stops it. It ends with the exit of the command, whatever that leaves
 * running. Fails with `ProcessNotStarted`, `ProcessLost` or `ProcessSignalled`.
 */
export const runInTimeLeft = Effect.fn('runInTimeLeft')(function* (deadline: Deadline, command: ChildProcess.Command) {
  const left = yield* timeLeft(deadline);

  if (Duration.isZero(left)) {
    return Option.none();
  }

  return yield* runBoundedProcess(command, left, {
    readUntil: 'exit',
  }).pipe(Effect.unwrapReason('ProcessUnfinished'), Effect.asSome, Effect.catchTag('ProcessTimedOut', Function.constant(Effect.succeedNone)));
});
