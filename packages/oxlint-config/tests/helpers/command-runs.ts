import { Duration, Effect, Path } from 'effect';
import { CliOutput, Command } from 'effect/cli';
import { ChildProcess } from 'effect/process';

import { toolRun } from '#tests/helpers/tool-run.ts';

/**
 * How long a program may take to end after it was asked to, before it is killed.
 */
const KILL_GRACE = Duration.seconds(2);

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

/**
 * Runs of the package's command line, `src/app/cli.ts`, as a program of its own, as a shell
 * starts it, given the folder of the suite, `import.meta.dirname` of `tests/app/cli.test.ts`.
 * It stands in for `commandLineRuns` of test-kit, for the reason {@link commandRuns} does.
 */
export const commandLineRuns = (suiteFolder: string) => {
  return Effect.fnUntraced(function* (args: readonly string[]) {
    const path = yield* Path.Path;

    return yield* toolRun(
      ChildProcess.make('node', [path.join(suiteFolder, '..', '..', 'src', 'app', 'cli.ts'), ...args], {
        env: {
          NODE_V8_COVERAGE: undefined,
        },
        extendEnv: true,
        forceKillAfter: KILL_GRACE,
        stdin: 'ignore',
      }),
    );
  });
};
