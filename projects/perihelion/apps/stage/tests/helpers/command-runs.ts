import { Effect } from 'effect';
import { CliOutput, Command } from 'effect/cli';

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
