import { Effect, Runtime } from 'effect';
import { CliOutput, Command } from 'effect/cli';

/**
 * A failure as a command line leaves it once it printed the failure's user message: `Command.runWith` marks it as
 * reported (`Runtime.errorReported` false), so the runtime does not print it a second time.
 */
export const asPrinted = <Failure extends object>(failure: Failure) => {
  // oxlint-disable-next-line no-restricted-properties, house/no-mutation -- runWith marks the failure in place (effect/cli Command.ts showUserError); a copy would drop the failure's class
  return Object.assign(failure, {
    [Runtime.errorReported]: false,
  });
};

/**
 * A command line of the stage, run on the given arguments under a formatter without colours, so the help and the
 * errors a test reads do not change with the terminal or `FORCE_COLOR`.
 */
export const runsOf = <Name extends string, Input, ContextInput, Failure, Requirements>(command: Command.Command<Name, Input, ContextInput, Failure, Requirements>) => {
  const run = Command.runWith(command, {
    version: '0.0.0',
  });

  return (args: readonly string[]) => {
    return run(args).pipe(
      Effect.provideService(
        CliOutput.Formatter,
        CliOutput.defaultFormatter({
          colors: false,
        }),
      ),
    );
  };
};
