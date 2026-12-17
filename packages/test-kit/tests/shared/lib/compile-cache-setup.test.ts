import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runBoundedProcess, unindent } from '@microeinhundert/effect-kit';
import { Array, Duration, Effect, FileSystem, Function, Option, Path, pipe, String } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { temporaryDirectory } from '#src/shared/lib/temporary-files.ts';

/**
 * How long a run of the setup's script may take: starting Node on the sources.
 */
const RUN_DEADLINE = Duration.seconds(30);

/**
 * How long a case may run: the deadline, with room to spare.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.seconds(60));

/**
 * The setup file of a kit as it writes it, handed the project the case describes: prints what the setup provides as a
 * `key=value` line, whether the folder exists while the run lasts and whether it exists after the teardown.
 */
const SETUP_SCRIPT = unindent`
  import { existsSync } from 'node:fs';

  import { compileCacheSetup } from '${import.meta.resolve('#src/shared/lib/compile-cache-setup.ts')}';

  let folder = '';
  const teardown = await compileCacheSetup('demo-kit-test-compile-cache-')({
    provide: (key, value) => {
      folder = value;
      process.stdout.write(key + '=' + value + '\\n');
    },
  });

  process.stdout.write('during=' + existsSync(folder) + '\\n');
  await teardown();
  process.stdout.write('after=' + existsSync(folder) + '\\n');
`;

layer(NodeServices.layer, {
  excludeTestServices: true,
})('The compile-cache global setup of a kit', (it) => {
  it.effect(
    'hands the tests an empty folder led by the kit’s prefix for the run, which the teardown removes',
    () => {
      return Effect.gen(function* () {
        const fileSystem = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* temporaryDirectory();
        const script = path.join(root, 'setup.mjs');

        yield* fileSystem.writeFileString(script, SETUP_SCRIPT);

        const run = yield* runBoundedProcess(
          ChildProcess.make('node', ['--no-warnings', script], {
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

        const [provided, during, after] = pipe(
          run.stdout,
          String.trim,
          String.split('\n'),
          Array.map((line) => {
            return pipe(
              line,
              String.indexOf('='),
              Option.match({
                onNone: Function.constant(''),
                onSome: (at) => {
                  return String.slice(line, at + 1);
                },
              }),
            );
          }),
        );

        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(0));
        assert.isTrue(String.startsWith(run.stdout, 'compileCache='));
        assert.include(path.basename(provided ?? ''), 'demo-kit-test-compile-cache-');
        assert.deepStrictEqual([during, after], ['true', 'false']);
      });
    },
    CASE_TIMEOUT,
  );
});
