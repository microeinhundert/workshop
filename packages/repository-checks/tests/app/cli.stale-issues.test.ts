import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runBoundedProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Duration, Effect, Path } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * How long a run of the program may take: it starts Node and reads no network.
 */
const RUN_DEADLINE = Duration.seconds(20);

/**
 * Runs the program from its source in a folder that is no working copy, so that it never asks GitHub.
 */
const run = Effect.fnUntraced(function* (args: readonly string[]) {
  const path = yield* Path.Path;
  const program = path.join(import.meta.dirname, '..', '..', 'src', 'app', 'cli.ts');
  const root = yield* temporaryDirectory();

  return yield* runBoundedProcess(
    ChildProcess.make('node', ['--no-warnings', program, 'stale-issues', ...args], {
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

// A live clock, since a run is bounded by a real deadline.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('repository-checks stale-issues', (it) => {
  it.effect('exits with 2 and says why where it can read no issues, printing nothing that reads as an empty list', () => {
    return Effect.gen(function* () {
      const { exitCode, stderr, stdout } = yield* run([]);

      assert.strictEqual(exitCode, ChildProcessSpawner.ExitCode(2));
      assert.strictEqual(stdout, '');
      assert.include(stderr, 'The remote `origin`');
    });
  });

  it.effect('exits with 2 after a help text, which is no answer', () => {
    return Effect.gen(function* () {
      const { exitCode, stdout } = yield* run(['--help']);

      assert.strictEqual(exitCode, ChildProcessSpawner.ExitCode(2));
      assert.include(stdout, 'finished or left behind');
    });
  });
});
