import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runBoundedProcess, unindent } from '@microeinhundert/effect-kit';
import { printedBy } from '@microeinhundert/test-kit';
import { Config, Duration, Effect, FileSystem, Layer, Path, Schema } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';
import { TestConsole } from 'effect/testing';

import { SOURCE_HASHES_FILE, sourceHashes } from '#src/shared/lib/bundle-hashes.ts';
import { pretestProgram } from '#src/shared/lib/kit-programs.ts';
import { kitPackage } from '#tests/helpers/kit-package.ts';
import { ENSURE_BUILT_SERVICES, STAGED_CONFIG } from '#tests/helpers/staged-package.ts';

/**
 * How long a run of a kit's script may take: starting Node on the sources and running a stand-in build.
 */
const RUN_DEADLINE = Duration.seconds(30);

/**
 * How long a case may run: the deadline, with room to spare.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.seconds(60));

/**
 * The module the scripts below import.
 */
const KIT_PROGRAMS = import.meta.resolve('#src/shared/lib/kit-programs.ts');

/**
 * A kit's tooling module as the kit writes it, run by Node: `runPackBuild(import.meta.dirname, config)`, where the
 * configuration is the one the case passes as its first argument and the folder is the one it passes as its second.
 */
const PACK_BUILD_SCRIPT = unindent`
  import { runPackBuild } from '${KIT_PROGRAMS}';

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
 * Runs a kit's script with Node, over the stand-in `vp` of the package's `bin/`, and returns how it ended and what it
 * wrote.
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

layer(Layer.merge(ENSURE_BUILT_SERVICES, TestConsole.layer), {
  buildPerTest: true,
  excludeTestServices: true,
})('The programs of a kit’s tooling', (it) => {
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

      const printed = yield* printedBy(
        pretestProgram(path.join(root, 'tooling', 'pack'), STAGED_CONFIG, {
          build: {
            args: [],
            command: 'true',
          },
          name: 'stand-in',
        }),
      );

      assert.include(printed.logText, 'stand-in: rebuilding the stale bundle');
      assert.include(printed.logText, 'src/app/cli.ts differs from what dist/cli.mjs was built from');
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
});
