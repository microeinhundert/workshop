import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE, runBoundedProcess } from '@microeinhundert/effect-kit';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Duration, Effect, FileSystem, Path } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { checkLog, failedTests } from '#tests/helpers/check-logs.ts';

/**
 * How long the script may take: it starts Node once and waits a few seconds at most.
 */
const RUN_DEADLINE = Duration.seconds(25);

/**
 * A root check that failed at the limit of one test.
 */
const LIMITED_LOG = checkLog([
  {
    folder: '/elsewhere/packages/kit',
    lines: [failedTests(1), ' FAIL  tests/a.test.ts > a', 'TestTimeoutError: Test timed out in 5000ms.'],
    task: '@house/kit#test',
  },
]);

/**
 * A folder with an `npm` that stands for the root check: it prints the log and exits with the code.
 */
const standIn = Effect.fnUntraced(function* (log: string, code: number) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const folder = yield* temporaryDirectory({
    'bin/npm': `#!/bin/sh\ncat "$(dirname "$0")/../log.txt"\nexit ${code}\n`,
    'log.txt': log,
  });

  yield* fileSystem.chmod(path.join(folder, 'bin', 'npm'), 0o755);

  return folder;
});

/**
 * Starts the check that stands in with `scripts/check-agent.sh`, whose files go into the folder, and waits for its
 * verdict. Both steps are one process here, since the end of a bounded one takes what it left running with it.
 */
const verdictOn = Effect.fnUntraced(function* (log: string, code: number) {
  const path = yield* Path.Path;
  const folder = yield* standIn(log, code);
  const steps = 'PATH="$0/bin:$PATH"; sh scripts/check-agent.sh start && sh scripts/check-agent.sh wait 20';

  return yield* runBoundedProcess(
    ChildProcess.make('sh', ['-c', steps, folder], {
      cwd: path.join(import.meta.dirname, '..', '..', '..', '..'),
      env: {
        CHECK_AGENT_DIR: folder,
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
})('check:agent', (it) => {
  it.effect('says that a check failed at time limits alone, with the load, and still exits as failed', () => {
    return Effect.gen(function* () {
      const { exitCode, stdout } = yield* verdictOn(LIMITED_LOG, 1);

      assert.strictEqual(exitCode, ChildProcessSpawner.ExitCode(1));
      assert.include(stdout, "Every failure is a time limit (1 test: 1 by Vitest's");
      assert.match(stdout, /The load while it ran: \d+ on average/u);
      assert.include(stdout, 'Alone: (cd /elsewhere/packages/kit && npx vp test run tests/a.test.ts)');
      assert.include(stdout, 'the root check failed with exit 1');
    });
  });

  it.effect('adds nothing to the verdict on a check that failed otherwise', () => {
    return Effect.gen(function* () {
      const { exitCode, stderr, stdout } = yield* verdictOn('src/a.ts(1,1): error TS2322\n', 2);

      assert.strictEqual(exitCode, ChildProcessSpawner.ExitCode(2));
      assert.strictEqual(stderr, '');
      assert.notInclude(stdout, 'time limit');
    });
  });

  it.effect('exits with 0 where the check passed', () => {
    return Effect.gen(function* () {
      const { exitCode, stdout } = yield* verdictOn('Tasks: 9 successful\n', 0);

      assert.strictEqual(exitCode, ChildProcessSpawner.ExitCode(0));
      assert.include(stdout, 'the root check passed');
    });
  });
});
