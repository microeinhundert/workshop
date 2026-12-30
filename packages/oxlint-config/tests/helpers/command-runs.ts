import { Effect } from 'effect';
import { CliOutput, Command } from 'effect/cli';

/**
 * Runs of a command in the test's process, whose help and errors have no colours,
 * whatever terminal or `FORCE_COLOR` the tests run under. It stands in for `commandRuns`
 * of test-kit, which is linted with this package and so cannot be a dependency of it.
 */
export const commandRuns = <const Name extends string, Input, Context, Failure, Requirements>(command: Command.Command<Name, Input, Context, Failure, Requirements>) => {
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
