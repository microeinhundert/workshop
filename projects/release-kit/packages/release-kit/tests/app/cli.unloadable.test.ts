import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runBoundedProcess, unindent } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Duration, Effect, Path } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * How long a run of the bin may take: starting Node on the sources and failing to load takes a second or two.
 */
const RUN_DEADLINE = Duration.seconds(15);

/**
 * How long a case may run: the deadline, with room to spare.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.seconds(30));

/**
 * A folder whose preload makes the bin's import of its command line (`#src/app/cli.ts`) fail, as a chunk a build
 * stopped half-way did not write does: `register.mjs` is the module to preload.
 */
const UNLOADABLE_CLI = {
  'hooks.mjs': unindent`
    export const resolve = (specifier, context, next) => {
      if (specifier === '#src/app/cli.ts') {
        return { shortCircuit: true, url: new URL('./missing-chunk.mjs', import.meta.url).href };
      }

      return next(specifier, context);
    };
  `,
  'register.mjs': unindent`
    import { register } from 'node:module';

    register('./hooks.mjs', import.meta.url);
  `,
  'report-cache.mjs': unindent`
    import { getCompileCacheDir } from 'node:module';

    process.on('exit', () => {
      process.stderr.write('compile-cache-dir=' + getCompileCacheDir() + '\\n');
    });
  `,
};

// A live clock, since a run is bounded by a real deadline.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('release-kit bin whose command line cannot load', (it) => {
  it.effect(
    'ends with 1, naming the build to run, instead of Node’s unhandled rejection',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;
        const root = yield* temporaryDirectory(UNLOADABLE_CLI);
        const bin = path.join(import.meta.dirname, '..', '..', 'src', 'app', 'bin.ts');

        const run = yield* runBoundedProcess(
          ChildProcess.make('node', ['--import', path.join(root, 'register.mjs'), '--no-warnings', bin, 'plan'], {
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

        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(1));
        assert.include(run.stderr, 'release-kit could not load its command line');
        assert.include(run.stderr, 'npm run build -w @microeinhundert/release-kit');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'keeps Node’s compile cache in node_modules/.cache/release-kit of the package that holds the bin',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;
        const root = yield* temporaryDirectory(UNLOADABLE_CLI);
        const bin = path.join(import.meta.dirname, '..', '..', 'src', 'app', 'bin.ts');

        const run = yield* runBoundedProcess(
          ChildProcess.make('node', ['--import', path.join(root, 'register.mjs'), '--import', path.join(root, 'report-cache.mjs'), '--no-warnings', bin, 'plan'], {
            cwd: root,
            env: {
              NODE_COMPILE_CACHE: undefined,
              NODE_DISABLE_COMPILE_CACHE: undefined,
              NODE_V8_COVERAGE: undefined,
            },
            extendEnv: true,
            forceKillAfter: PROCESS_GRACE,
            stdin: 'ignore',
          }),
          RUN_DEADLINE,
        );

        assert.include(run.stderr, `compile-cache-dir=${path.join(import.meta.dirname, '..', '..', 'src', 'node_modules', '.cache', 'release-kit', 'compile-cache')}`);
      });
    },
    CASE_TIMEOUT,
  );
});
