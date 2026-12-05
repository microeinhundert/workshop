import { Duration, Effect, FileSystem, Path, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { toolRun } from '#tests/helpers/tool-run.ts';

/**
 * How long the lint run gets to stop before it is killed.
 */
const LINT_SHUTDOWN_GRACE = Duration.seconds(5);

/**
 * The folder of the package, below `tests/`, that holds the fixture of a run while it lasts.
 */
const FIXTURE_FOLDER = 'tests/lint-probe';

/**
 * Writes the fixture module to the package's fixture folder and removes the folder when the scope closes.
 */
const writeFixture = Effect.fn('writeFixture')(function* (source: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const folder = path.resolve(FIXTURE_FOLDER);

  yield* Effect.acquireRelease(
    Effect.andThen(
      fileSystem.makeDirectory(folder, {
        recursive: true,
      }),
      fileSystem.writeFileString(path.join(folder, 'probe.ts'), source),
    ),
    () => {
      return fileSystem
        .remove(folder, {
          force: true,
          recursive: true,
        })
        .pipe(Effect.orDie);
    },
  );
});

/**
 * Lints one module through the effect-tsgo wrapper (`effect-tsgo --tsrs-lint vp lint`), which loads the `effecttsgo`
 * plugin that the Oxlint probe and the plain `oxlint` binary refuse ("Unknown plugin"), with this package's own
 * configuration, and returns the exit code and the printed report, standard output then standard error. The module is
 * written to a fixture file in the package for the run and removed after it, so only one test of the package may use this
 * helper at a time (the tests of one file run in order).
 */
export const wrapperLint = Effect.fn('wrapperLint')(function* (source: string) {
  const path = yield* Path.Path;

  yield* writeFixture(source);

  const { exitCode, stderr, stdout } = yield* toolRun(
    ChildProcess.make('effect-tsgo', ['--tsrs-lint', 'vp', 'lint', `${FIXTURE_FOLDER}/probe.ts`], {
      cwd: path.resolve('.'),
      forceKillAfter: LINT_SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );

  return {
    exitCode,
    output: String.concat(stdout, stderr),
  };
}, Effect.scoped);
