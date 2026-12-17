import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runBoundedProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Duration, Effect, FileSystem, Path } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * How long a run of the stand-in may take.
 */
const RUN_DEADLINE = Duration.seconds(15);

/**
 * How long a case may run: the deadline, with room to spare.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.seconds(30));

/**
 * Runs the committed stand-in `bin/release-kit.mjs` placed in a folder with the files the case names (`dist/cli.mjs`
 * or none), as the package manager's link runs it.
 */
const runStandIn = Effect.fnUntraced(function* (files: { readonly [key: string]: string }) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  const stub = yield* fileSystem.readFileString(path.join(import.meta.dirname, '..', '..', 'bin', 'release-kit.mjs'));

  const root = yield* temporaryDirectory({
    'bin/release-kit.mjs': stub,
    ...files,
  });

  return yield* runBoundedProcess(
    ChildProcess.make('node', [path.join(root, 'bin', 'release-kit.mjs')], {
      cwd: root,
      env: {
        NODE_V8_COVERAGE: undefined,
      },
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
    RUN_DEADLINE,
  );
});

layer(NodeServices.layer, {
  excludeTestServices: true,
})('release-kit stand-in bin', (it) => {
  it.effect(
    'ends with 1, naming the build to run, where the bundle is cut off',
    () => {
      return Effect.gen(function* () {
        const run = yield* runStandIn({
          'dist/cli.mjs': 'export const cut = ;',
        });

        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(1));
        assert.include(run.stderr, 'release-kit could not load its command line');
        assert.include(run.stderr, 'Fix: Run `npm run build -w @microeinhundert/release-kit`');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'ends with 1, naming the build to run, where the bundle is not built',
    () => {
      return Effect.gen(function* () {
        const run = yield* runStandIn({});

        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(1));
        assert.include(run.stderr, 'release-kit is not built');
        assert.include(run.stderr, 'npm run build -w @microeinhundert/release-kit');
      });
    },
    CASE_TIMEOUT,
  );
});
