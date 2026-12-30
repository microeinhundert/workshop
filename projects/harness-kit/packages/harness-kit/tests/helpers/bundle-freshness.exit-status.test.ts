import { NodeServices } from '@effect/platform-node';
import { assert, inject, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { workspaceRoot } from '@microeinhundert/workspaces';
import { Array, Duration, Effect, FileSystem, Path, String } from 'effect';
import { ChildProcess } from 'effect/process';

import { BUNDLE, kitBundledSources, OWN_SOURCES } from '#tooling/pack/bundle-config.ts';

/**
 * How long a case may run: one `npm run test:coverage` of a single bundled-bin suite, with coverage of all of `src/`.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.minutes(2));

/**
 * The package's folder, two folders above this file's folder.
 */
const PACKAGE_ROOT = ['..', '..'];

/**
 * What the package's run reads of the package itself, linked into the
 * stand-in package: everything but `dist/`, which each case lays out itself.
 */
const PACKAGE_ENTRIES = ['package.json', 'src', 'tests', 'tooling', 'tsconfig.declarations.json', 'vite.config.ts'];

/**
 * One bundled-bin suite, which stops on a bundle that is not current (`tests/helpers/bundled-bin.ts`).
 */
const BUNDLED_BIN_SUITE = 'tests/app/cli.debug.test.ts';

/**
 * Coverage thresholds of zero, so that only the suite's outcome,
 * not the coverage of one suite, decides the exit status.
 */
const NO_THRESHOLDS = ['--coverage.thresholds.lines=0', '--coverage.thresholds.branches=0', '--coverage.thresholds.functions=0'];

/**
 * The environment of the nested run beside this run's own: without what this Vitest run sets for its workers, so that
 * the nested Vitest starts as `npm run test:coverage` does in a shell, and without colour, which Vite+ and CI turn
 * on and whose codes would split the summary lines the cases read.
 */
const NESTED_ENVIRONMENT = {
  [BUNDLE.noBuildVariable]: 'true',
  FORCE_COLOR: undefined,
  NO_COLOR: '1',
  NODE_V8_COVERAGE: undefined,
  VITEST: undefined,
  VITEST_MODE: undefined,
  VITEST_POOL_ID: undefined,
  VITEST_WORKER_ID: undefined,
};

/**
 * A stand-in of the workspace in a temporary folder, laid out as the repository is: its root manifest and
 * `node_modules`, the packages the package bundles linked at their places, and the package itself at its place, its
 * entries linked to the real ones but for its `dist/`, which each case lays out; returns the stand-in package's folder.
 * The bundle's hashes name the bundled sources by their path from the package, so the stand-in keeps those paths.
 */
const standInPackage = Effect.gen(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const packageRoot = path.join(import.meta.dirname, ...PACKAGE_ROOT);
  const repository = yield* workspaceRoot(packageRoot);
  const workspace = yield* temporaryDirectory();
  const standIn = path.join(workspace, path.relative(repository, packageRoot));

  yield* fileSystem.makeDirectory(standIn, {
    recursive: true,
  });
  yield* fileSystem.symlink(path.join(repository, 'node_modules'), path.join(workspace, 'node_modules'));
  yield* fileSystem.copyFile(path.join(repository, 'package.json'), path.join(workspace, 'package.json'));

  const sources = yield* kitBundledSources(packageRoot);

  yield* Effect.forEach(
    Array.difference(sources, OWN_SOURCES),
    (source) => {
      const bundled = path.dirname(path.join(packageRoot, source));
      const place = path.join(workspace, path.relative(repository, bundled));

      return Effect.andThen(
        fileSystem.makeDirectory(path.dirname(place), {
          recursive: true,
        }),
        fileSystem.symlink(bundled, place),
      );
    },
    {
      concurrency: 1,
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
 * Runs the stand-in package's `npm run test:coverage` on the bundled-bin suite alone, without the steps that build
 * the kits before it, which the stand-in of the workspace lacks.
 */
const testCoverageRun = (standIn: string) => {
  return runProcess(
    ChildProcess.make('npm', ['run', '-s', '--ignore-scripts', 'test:coverage', '--prefix', standIn, '--', 'run', BUNDLED_BIN_SUITE, ...NO_THRESHOLDS], {
      env: NESTED_ENVIRONMENT,
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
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
        const problem = inject('staleBundle');

        // The nested run links the package's own `dist/`: where that is not current (a source of a bundled package
        // changed since the build), the nested run stops on it and this case would fail like a regression, so it stops
        // here, with what is stale and the build to run (`tests/helpers/bundle-freshness.ts`).
        if (String.isNonEmpty(problem)) {
          return yield* Effect.die(new Error(problem));
        }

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
