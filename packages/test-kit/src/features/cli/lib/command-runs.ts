import { Effect, Predicate, Runtime, Schema } from 'effect';
import { CliError, CliOutput, Command } from 'effect/cli';

/**
 * Whether a failure is Effect's own error for a handler's failure, which declares the mark itself.
 */
const isUserError = Schema.is(CliError.UserError);

/**
 * Whether `Command.runWith` marked a failure as reported: it does so only to a failure with a user message, which it
 * prints.
 */
const isMarked = (failure: unknown): failure is object => {
  return Predicate.isObject(failure) && Predicate.isNotUndefined(CliError.getUserMessage(failure));
};

/**
 * The failure as it was made, without the mark `Command.runWith` sets on it once it printed the failure's user message
 * (`Runtime.errorReported` false, so the runtime does not print it a second time). Effect assigns the mark to the
 * failure itself (`showUserError` of effect/cli), and a test that compares the failure with one it made would not find
 * them equal. A copy cannot stand in: an object made with the failure's prototype and properties is no `Error` to the
 * assertion library, which compares by the internal type, so Effect's own assignment is undone on the failure, in this
 * one place: a `CliError.UserError` gets back the `true` it declares, any other failure loses the property. A failure
 * without a user message is given as it is, with what it declares itself, such as the `false` of a
 * `CliError.ShowHelp` (a refused argument) or of a command that printed its own report. A failure that has a user
 * message and declares the mark too loses its declaration, which the assignment overwrote.
 */
const unreported = <Failure>(failure: Failure): Failure => {
  if (!isMarked(failure)) {
    return failure;
  }

  if (isUserError(failure)) {
    // oxlint-disable-next-line house/no-mutation -- puts back the value effect/cli assigned over, which no copy of an Error can replace.
    Reflect.set(failure, Runtime.errorReported, true);

    return failure;
  }

  // oxlint-disable-next-line house/no-mutation -- removes the one mark effect/cli assigned to the failure, which no copy of an Error can replace.
  Reflect.deleteProperty(failure, Runtime.errorReported);

  return failure;
};

/**
 * Runs of an `effect/cli` command on arguments, as a test reads them: the help and the errors print under a formatter
 * without colours, so they do not change with the terminal or `FORCE_COLOR`, and a failure of the command or of its
 * arguments is given without the mark `Command.runWith` leaves on it, so a test compares it as a whole instance with
 * one it makes. What the run printed is read with `printedBy`.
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
