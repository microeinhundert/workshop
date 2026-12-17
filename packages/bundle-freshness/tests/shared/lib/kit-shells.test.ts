import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runBoundedProcess, unindent } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Config, Duration, Effect, FileSystem, Function, Layer, MutableRef, Path, pipe, Record, Schema, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { TestConsole } from 'effect/testing';

import { bundleGlobalSetup, type GlobalSetupBuild, pretestProgram, type SetupProject } from '#src/shared/lib/kit-shells.ts';
import type { BuildCommand } from '#src/shared/lib/run-build.ts';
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
  const systemPath = yield* Config.String('PATH');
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

/**
 * A build that writes the bundle into `dist/` of the package it runs in, as the global setup's build command.
 */
const BUILD_SCRIPT = `import { mkdirSync, writeFileSync } from 'node:fs';\nmkdirSync('dist', { recursive: true });\nwriteFileSync('dist/cli.mjs', '');\n`;

/**
 * The command that runs `BUILD_SCRIPT` in the package, its output kept out of the test run's.
 */
const BUILD_SCRIPT_COMMAND: BuildCommand = {
  args: ['build.mjs'],
  command: 'node',
  output: 'capture',
};

/**
 * A package whose bundle is missing while the hashes of its sources are current: what the build of `BUILD_SCRIPT`
 * leaves a current bundle in.
 */
const builtSourcesPackage = Effect.fnUntraced(function* () {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const root = yield* kitPackage({
    'build.mjs': BUILD_SCRIPT,
  });

  yield* fileSystem.makeDirectory(path.join(root, 'dist'), {
    recursive: true,
  });
  const hashes = yield* sourceHashes(root, STAGED_CONFIG.ownSources);
  yield* fileSystem.writeFileString(path.join(root, SOURCE_HASHES_FILE), hashes);

  return root;
});

/**
 * Runs a kit's Vitest global setup for the package at `root`, as Vitest runs it before the test files load, and returns
 * what it hands the tests, as `key=value` lines in the order it hands them.
 */
const runGlobalSetup = Effect.fnUntraced(function* (root: string, setup?: GlobalSetupBuild) {
  const provided = MutableRef.make(Array.empty<string>());

  const globalSetup = bundleGlobalSetup(STAGED_CONFIG, setup);

  const project: SetupProject = {
    config: {
      root,
    },
    provide: (key, value) => {
      MutableRef.update(provided, Array.append(`${key}=${value}`));
    },
  };

  yield* Effect.promise((signal) => {
    return globalSetup(project, signal);
  });

  return MutableRef.get(provided);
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

  it.effect('hands the tests what is wrong with a bundle that is not built, as `staleBundle`', () => {
    return Effect.gen(function* () {
      const root = yield* kitPackage();

      const provided = yield* runGlobalSetup(root);

      assert.lengthOf(provided, 1);
      assert.isTrue(String.startsWith(provided[0] ?? '', 'staleBundle='));
      assert.include(provided[0], 'dist/cli.mjs');
    });
  });

  it.effect(
    'builds a missing bundle where it is given the build, and hands the tests no problem',
    () => {
      return Effect.gen(function* () {
        const root = yield* builtSourcesPackage();

        const provided = yield* runGlobalSetup(root, {
          build: BUILD_SCRIPT_COMMAND,
        });

        assert.deepStrictEqual(provided, ['staleBundle=']);
      });
    },
    CASE_TIMEOUT,
  );

  it.effect(
    'builds with the kit’s own check beside the hashes, and hands the tests no problem once both pass',
    () => {
      return Effect.gen(function* () {
        const root = yield* builtSourcesPackage();

        const provided = yield* runGlobalSetup(root, {
          build: BUILD_SCRIPT_COMMAND,
          further: Function.constant(Effect.succeedNone),
        });

        assert.deepStrictEqual(provided, ['staleBundle=']);
      });
    },
    CASE_TIMEOUT,
  );
});
