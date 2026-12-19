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
  const launcher = yield* fileSystem.readFileString(path.join(import.meta.dirname, '..', '..', 'bin', 'kit-launcher.mjs'));

  const root = yield* temporaryDirectory({
    'bin/kit-launcher.mjs': launcher,
    'bin/release-kit.mjs': stub,
    // The subpath import of the launcher, as the package's manifest maps it; a case's own manifest replaces it.
    'package.json': '{"type":"module","imports":{"#bin/*":"./bin/*"}}\n',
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

/**
 * A package laid out as release-kit is in its repository, with a bin source that answers from a module it imports by
 * the package's own name: the import reaches `src/` only under the export condition the stand-in adds when it runs the
 * source, and `dist/entry.mjs` is never there.
 */
const SOURCE_PACKAGE = {
  // JSON as text, since the order of an export's conditions is what Node matches them in: `default` comes last.
  'package.json': '{"name":"probe-kit","type":"module","imports":{"#bin/*":"./bin/*"},"exports":{".":{"microeinhundert-source":"./src/app/entry.ts","default":"./dist/entry.mjs"}}}\n',
  'src/app/bin.ts': "import { origin } from 'probe-kit';\n\nprocess.stdout.write(origin + '\\n');\n",
  'src/app/entry.ts': "export const origin: string = 'source';\n",
};

layer(NodeServices.layer, {
  excludeTestServices: true,
})('release-kit stand-in bin', (it) => {
  it.effect(
    'runs the bin from src/, resolving the package to its sources, where the bundle is not built',
    () => {
      return Effect.gen(function* () {
        const run = yield* runStandIn(SOURCE_PACKAGE);

        assert.deepStrictEqual([run.exitCode, run.stdout], [ChildProcessSpawner.ExitCode(0), 'source\n']);
        assert.include(run.stderr, 'release-kit: dist/cli.mjs is not built, so it runs from src/');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'runs the bin from src/ where the bundle is cut off',
    () => {
      return Effect.gen(function* () {
        const run = yield* runStandIn({
          ...SOURCE_PACKAGE,
          'dist/cli.mjs': 'export const cut = ;',
        });

        assert.deepStrictEqual([run.exitCode, run.stdout], [ChildProcessSpawner.ExitCode(0), 'source\n']);
        assert.include(run.stderr, 'release-kit: dist/cli.mjs could not be loaded');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'ends with 1, naming the build to run, where the bundle is cut off',
    () => {
      return Effect.gen(function* () {
        const run = yield* runStandIn({
          'dist/cli.mjs': 'export const cut = ;',
        });

        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(1));
        assert.include(run.stderr, 'release-kit cannot run: dist/cli.mjs could not be loaded');
        assert.include(run.stderr, 'run the command again in a moment, and if it fails again, run `npm run build -w @microeinhundert/release-kit`');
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
        assert.include(run.stderr, 'release-kit cannot run: dist/cli.mjs is not built.');
        assert.include(run.stderr, 'npm run build -w @microeinhundert/release-kit');
      });
    },
    CASE_TIMEOUT,
  );
});
