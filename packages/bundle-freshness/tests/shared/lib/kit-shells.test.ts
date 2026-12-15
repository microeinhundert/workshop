import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runBoundedProcess, unindent } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Config, ConfigProvider, Duration, Effect, FileSystem, Layer, Path, pipe, Record, Schema, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { TestConsole } from 'effect/testing';

import { pretestProgram } from '#src/shared/lib/kit-shells.ts';
import { SOURCE_HASHES_FILE, sourceHashes } from '#src/shared/lib/source-hashes.ts';
import { ENSURE_BUILT_SERVICES, STAGED_CONFIG } from '#tests/helpers/staged-package.ts';

/**
 * How long a run of a shell's script may take: starting Node on the sources and running a stand-in build.
 */
const RUN_DEADLINE = Duration.seconds(30);

/**
 * How long a case may run: the deadline, with room to spare.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.seconds(60));

/**
 * The shell module the scripts below import.
 */
const SHELLS = import.meta.resolve('#src/shared/lib/kit-shells.ts');

/**
 * A kit's tooling module as the kit writes it, run by Node: `runPackBuild(import.meta.dirname, config)`, where the
 * configuration is the one the case passes as its first argument and the folder is the one it passes as its second.
 */
const PACK_BUILD_SCRIPT = unindent`
  import { runPackBuild } from '${SHELLS}';

  runPackBuild(process.argv[3], JSON.parse(process.argv[2]));
`;

/**
 * The Vitest global setup of a kit as its setup file writes it, handed the project the case describes: it prints what
 * the setup provides to the tests, as `key=value` lines, in the order it provides them.
 */
const GLOBAL_SETUP_SCRIPT = unindent`
  import { bundleGlobalSetup } from '${SHELLS}';

  const config = JSON.parse(process.argv[2]);
  const build = process.argv[4] === undefined ? undefined : { build: { args: [process.argv[4]], command: 'node' } };
  const setup = bundleGlobalSetup(config, build);

  await setup({
    config: { root: process.argv[3] },
    provide: (key, value) => {
      process.stdout.write(key + '=' + value + '\\n');
    },
  });
`;

/**
 * The staged configuration as the text a script reads from its first argument.
 */
const encodeConfig = Schema.encodeEffect(Schema.fromJsonString(Schema.Unknown));

/**
 * A stand-in for `vp pack` that writes a bundle into the folder `--out-dir` names and ends with the given status.
 */
const standInVp = (status: number) => {
  return `#!/bin/sh\nprintf '' > "$3/cli.mjs"\nexit ${status}\n`;
};

/**
 * A package with one source file, in a repository root of its own, and `tooling/pack/` for the kit's build module.
 */
const kitPackage = Effect.fnUntraced(function* (
  files: {
    readonly [key: string]: string;
  } = {},
) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    'package.json': '{"workspaces": ["packages/*"]}\n',
    'src/app/cli.ts': 'export {};\n',
    'tooling/pack/.keep': '',
    ...files,
  });

  const executables = pipe(Record.keys(files), Array.filter(String.startsWith('bin/')));

  yield* Effect.forEach(
    executables,
    (file) => {
      return fileSystem.chmod(path.join(root, file), 0o755);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return root;
});

/**
 * Runs a script of the shells with Node, over the stand-in `vp` of the package's `bin/`, and returns how it ended and
 * what it wrote.
 */
const runScript = Effect.fnUntraced(function* (root: string, script: string, args: readonly string[]) {
  const config = yield* encodeConfig(STAGED_CONFIG);
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;
  // The layer's provider holds the staged configuration, so the system's `PATH` is read from the environment itself.
  const systemPath = yield* Config.String('PATH').parse(ConfigProvider.fromEnv());
  const file = path.join(root, 'script.mjs');

  yield* fileSystem.writeFileString(file, script);

  return yield* runBoundedProcess(
    ChildProcess.make('node', ['--no-warnings', file, config, ...args], {
      cwd: root,
      env: {
        NODE_V8_COVERAGE: undefined,
        PATH: `${path.join(root, 'bin')}:${systemPath}`,
      },
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
    RUN_DEADLINE,
  );
});

layer(Layer.merge(ENSURE_BUILT_SERVICES, TestConsole.layer), {
  buildPerTest: true,
  excludeTestServices: true,
})('The shells of a kit’s tooling', (it) => {
  it.effect('runs a kit’s pretest program in the package two folders above its tooling folder', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const path = yield* Path.Path;
      const root = yield* kitPackage();

      yield* fileSystem.makeDirectory(path.join(root, 'dist'), {
        recursive: true,
      });
      yield* fileSystem.writeFileString(path.join(root, 'dist', 'cli.mjs'), '');
      const hashes = yield* sourceHashes(root, STAGED_CONFIG.ownSources);
      yield* fileSystem.writeFileString(path.join(root, SOURCE_HASHES_FILE), hashes);
      yield* fileSystem.writeFileString(path.join(root, 'src', 'app', 'cli.ts'), 'export const changed = 1;\n');

      const before = yield* TestConsole.logLines;

      yield* pretestProgram(path.join(root, 'tooling', 'pack'), STAGED_CONFIG, {
        build: {
          args: [],
          command: 'true',
        },
        name: 'stand-in',
      });

      const lines = yield* TestConsole.logLines;
      const line = pipe(lines, Array.drop(before.length), Array.map(globalThis.String), Array.join('\n'));

      assert.include(line, 'stand-in: the bundle was stale and is rebuilt');
      assert.include(line, 'src/app/cli.ts differs from what dist/cli.mjs was built from');
    });
  });

  it.effect(
    'builds a kit’s bundle with `vp pack` and the hashes of its sources, and ends with 0',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;

        const root = yield* kitPackage({
          'bin/vp': standInVp(0),
        });

        const run = yield* runScript(root, PACK_BUILD_SCRIPT, [path.join(root, 'tooling', 'pack')]);

        const bundle = yield* fileSystem.exists(path.join(root, 'dist', 'cli.mjs'));
        const hashes = yield* fileSystem.exists(path.join(root, SOURCE_HASHES_FILE));

        assert.deepStrictEqual([run.exitCode, run.stderr, bundle, hashes], [ChildProcessSpawner.ExitCode(0), '', true, true]);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'reports a failed `vp pack` once on standard error, by its message alone, and ends with 1',
    () => {
      return Effect.gen(function* () {
        const path = yield* Path.Path;

        const root = yield* kitPackage({
          'bin/vp': standInVp(3),
        });

        const run = yield* runScript(root, PACK_BUILD_SCRIPT, [path.join(root, 'tooling', 'pack')]);

        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(1));
        assert.include(run.stderr, 'vp pack exited 3');
        assert.notInclude(run.stderr, 'PackFailed');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'hands the tests what is wrong with a bundle that is not built, as `staleBundle`',
    () => {
      return Effect.gen(function* () {
        const root = yield* kitPackage();

        const run = yield* runScript(root, GLOBAL_SETUP_SCRIPT, [root]);

        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(0));
        assert.isTrue(String.startsWith(run.stdout, 'staleBundle='));
        assert.include(run.stdout, 'dist/cli.mjs');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'builds a missing bundle where it is given the build, and hands the tests no problem',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;

        const root = yield* kitPackage({
          'build.mjs': `import { mkdirSync, writeFileSync } from 'node:fs';\nmkdirSync('dist', { recursive: true });\nwriteFileSync('dist/cli.mjs', '');\n`,
        });

        yield* fileSystem.makeDirectory(path.join(root, 'dist'), {
          recursive: true,
        });
        const hashes = yield* sourceHashes(root, STAGED_CONFIG.ownSources);
        yield* fileSystem.writeFileString(path.join(root, SOURCE_HASHES_FILE), hashes);

        const run = yield* runScript(root, GLOBAL_SETUP_SCRIPT, [root, path.join(root, 'build.mjs')]);

        assert.deepStrictEqual([run.exitCode, run.stdout], [ChildProcessSpawner.ExitCode(0), 'staleBundle=\n']);
      });
    },
    CASE_TIMEOUT,
  );
});
