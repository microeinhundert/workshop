import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { runProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit/shared/lib/temporary-files.ts';
import { Array, Duration, Effect, FileSystem, Path } from 'effect';
import { ChildProcess } from 'effect/process';

import { repositoryPath } from '#tests/helpers/repository-files.ts';
import { bundledSources, OWN_SOURCES } from '#tooling/pack/source-hashes.ts';

/**
 * How long a case may run: one `npm run test:coverage` of a single bundled-bin suite, with coverage of all of `src/`.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.minutes(2));

/**
 * The package's folder, two folders above this file's folder.
 */
const PACKAGE_ROOT = ['..', '..'];

/**
 * What the package's run reads of the package itself, linked into the stand-in package: everything but `dist/`, which
 * each case lays out itself.
 */
const PACKAGE_ENTRIES = ['package.json', 'src', 'tests', 'tooling', 'vite.config.ts'];

/**
 * One bundled-bin suite, which stops on a bundle that is not current (`tests/helpers/bundled-bin.ts`).
 */
const BUNDLED_BIN_SUITE = 'tests/app/cli.debug.test.ts';

/**
 * Coverage thresholds of zero, so that only the suite's outcome, not the coverage of one suite, decides the exit status.
 */
const NO_THRESHOLDS = ['--coverage.thresholds.lines=0', '--coverage.thresholds.branches=0', '--coverage.thresholds.functions=0'];

/**
 * The environment of the nested run beside this run's own: without what this Vitest run sets for its workers, so that the
 * nested Vitest starts as `npm run test:coverage` does in a shell, and without colour, which Turborepo and CI turn on and
 * whose codes would split the summary lines the cases read.
 */
const NESTED_ENVIRONMENT = {
  FORCE_COLOR: undefined,
  NO_COLOR: '1',
  NODE_V8_COVERAGE: undefined,
  VITEST: undefined,
  VITEST_MODE: undefined,
  VITEST_POOL_ID: undefined,
  VITEST_WORKER_ID: undefined,
};

/**
 * How long the nested run may take to stop once the case is interrupted.
 */
const SHUTDOWN_GRACE = Duration.seconds(1);

/**
 * The stand-in workspace's root manifest, which declares its packages, so the stand-in package finds the packages it
 * bundles by name, as in the repository.
 */
const STAND_IN_MANIFEST = '{ "workspaces": ["packages/*"] }\n';

/**
 * A stand-in of the workspace in a temporary folder, its packages and `node_modules` linked to the real ones, but for
 * the package's `dist/`, which each case lays out, and the packages it bundles linked beside it, wherever they sit in the
 * repository; returns the stand-in package's folder.
 */
const standInPackage = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const packageRoot = path.join(import.meta.dirname, ...PACKAGE_ROOT);
  const workspace = yield* temporaryDirectory();
  const standIn = path.join(workspace, 'packages', 'harness-kit');

  yield* fileSystem.makeDirectory(standIn, {
    recursive: true,
  });
  const modules = yield* repositoryPath('node_modules');

  yield* fileSystem.symlink(modules, path.join(workspace, 'node_modules'));
  yield* fileSystem.writeFileString(path.join(workspace, 'package.json'), STAND_IN_MANIFEST);

  const sources = yield* bundledSources(packageRoot);

  yield* Effect.forEach(
    Array.difference(sources, OWN_SOURCES),
    (source) => {
      const bundled = path.dirname(path.join(packageRoot, source));

      return fileSystem.symlink(bundled, path.join(workspace, 'packages', path.basename(bundled)));
    },
    {
      concurrency: 'unbounded',
    },
  );
  yield* Effect.forEach(
    PACKAGE_ENTRIES,
    (entry) => {
      return fileSystem.symlink(path.join(packageRoot, entry), path.join(standIn, entry));
    },
    {
      concurrency: 'unbounded',
    },
  );

  return standIn;
});

/**
 * Runs the stand-in package's `npm run test:coverage` on the bundled-bin suite alone.
 */
const testCoverageRun = (standIn: string) => {
  return runProcess(
    ChildProcess.make('npm', ['run', '-s', 'test:coverage', '--prefix', standIn, '--', 'run', BUNDLED_BIN_SUITE, ...NO_THRESHOLDS], {
      env: NESTED_ENVIRONMENT,
      extendEnv: true,
      forceKillAfter: SHUTDOWN_GRACE,
      stdin: 'ignore',
    }),
  );
};

layer(NodeServices.layer, {
  excludeTestServices: true,
})('Bundle freshness exit status', (it) => {
  it.effect(
    'fails the package’s test:coverage run, exiting non-zero, when a bundled-bin suite stops on a dist that is not current',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;

        const standIn = yield* standInPackage;
        const dist = path.join(standIn, 'dist');
        yield* fileSystem.makeDirectory(dist);
        yield* fileSystem.writeFileString(path.join(dist, 'cli.mjs'), '');
        yield* fileSystem.writeFileString(path.join(dist, 'sources.sha256'), '');

        const run = yield* testCoverageRun(standIn);

        assert.notStrictEqual(run.exitCode, 0);
        assert.include(run.stdout + run.stderr, 'dist is not current, run build');
        assert.include(run.stdout + run.stderr, 'Tests  1 failed (1)');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'passes the same run, exiting 0, on the package’s current build',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const packageRoot = path.join(import.meta.dirname, ...PACKAGE_ROOT);

        const standIn = yield* standInPackage;
        yield* fileSystem.symlink(path.join(packageRoot, 'dist'), path.join(standIn, 'dist'));

        const run = yield* testCoverageRun(standIn);

        assert.strictEqual(run.exitCode, 0);
        assert.include(run.stdout + run.stderr, 'Tests  1 passed (1)');
      });
    },
    CASE_TIMEOUT,
  );
});
