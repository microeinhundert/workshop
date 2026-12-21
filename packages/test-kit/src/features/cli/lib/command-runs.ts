import { Effect, Predicate, Runtime } from 'effect';
import { CliOutput, Command } from 'effect/cli';

/**
 * The failure as it was made, without the mark `Command.runWith` sets on it once it printed the failure's user message
 * (`Runtime.errorReported` false, so the runtime does not print it a second time). Effect assigns the mark to the
 * failure itself (`showUserError` of effect/cli), and a test that compares the failure with one it made would not find
 * them equal. A copy cannot stand in: an object made with the failure's prototype and properties is no `Error` to the
 * assertion library, which compares by the internal type, so the mark is removed from the failure, in this one place,
 * undoing Effect's own assignment. A failure that is no object is given as it is.
 */
const unreported = <Failure>(failure: Failure): Failure => {
  if (Predicate.isObject(failure)) {
    // oxlint-disable-next-line house/no-mutation -- removes the one mark effect/cli assigned to the failure, which no copy of an Error can replace
    Reflect.deleteProperty(failure, Runtime.errorReported);
  }

  return failure;
};

/**
 * Runs of an `effect/cli` command on arguments, as a test reads them: the help and the errors print under a formatter
 * without colours, so they do not change with the terminal or `FORCE_COLOR`, and a failure of the command is given
 * without the mark `Command.runWith` leaves on it, so a test compares it as a whole instance with one it makes. What
 * the run printed is read with `printedBy`.
 */
export const commandRuns = <Name extends string, Input, ContextInput, Failure, Requirements>(command: Command.Command<Name, Input, ContextInput, Failure, Requirements>) => {
  const run = Command.runWith(command, {
    version: '0.0.0',
  });

  return (args: readonly string[]) => {
    return run(args).pipe(
      Effect.mapError(unreported),
      Effect.provideService(
        CliOutput.Formatter,
        CliOutput.defaultFormatter({
          colors: false,
        }),
      ),
    );
  };
};
