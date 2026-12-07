import { Duration, Effect, FileSystem, Path, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { toolRun } from '#tests/helpers/tool-run.ts';

/**
 * How long the lint run gets to stop before it is killed.
 */
const LINT_SHUTDOWN_GRACE = Duration.seconds(5);

/**
 * The folder of the package that holds the fixture folders of the runs, as a path from the package: each run gets a
 * folder of its own below it, in the package so the configuration still resolves from there.
 */
const FIXTURE_PARENT = 'tests';

/**
 * Writes the fixture module to a folder of its own below {@link FIXTURE_PARENT}, which two runs at once never share, and
 * removes the folder when the scope closes. Returns the module's path from the package.
 */
const writeFixture = Effect.fn('writeFixture')(function* (source: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const folder = yield* fileSystem.makeTempDirectoryScoped({
    directory: path.resolve(FIXTURE_PARENT),
    prefix: 'lint-probe-',
  });

  const file = path.join(folder, 'probe.ts');

  yield* fileSystem.writeFileString(file, source);

  return path.relative(path.resolve('.'), file);
});

/**
 * Lints one module through the effect-tsgo wrapper (`effect-tsgo --tsrs-lint vp lint`), which loads the `effecttsgo`
 * plugin that the Oxlint probe and the plain `oxlint` binary refuse ("Unknown plugin"), with this package's own
 * configuration, and returns the exit code and the printed report, standard output then standard error. The module is
 * written to a fixture folder of the run's own in the package and removed after it, so runs at once, of one test file or
 * of several, never see each other's module.
 */
export const wrapperLint = Effect.fn('wrapperLint')(function* (source: string) {
  const path = yield* Path.Path;

  const fixture = yield* writeFixture(source);

  const { exitCode, stderr, stdout } = yield* toolRun(
    ChildProcess.make('effect-tsgo', ['--tsrs-lint', 'vp', 'lint', fixture], {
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
