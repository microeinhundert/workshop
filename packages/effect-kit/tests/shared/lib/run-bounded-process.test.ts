import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Clock, Duration, Effect } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { ProcessNotStarted, ProcessSignalled, ProcessTimedOut, ProcessUnfinished } from '#src/shared/lib/process-failures.ts';
import { runBoundedProcess } from '#src/shared/lib/run-bounded-process.ts';

/**
 * How long a case gets before it counts as a hang.
 */
const CASE_TIMEOUT = Duration.seconds(30);

/**
 * How long a child gets to stop when its run is interrupted before it is killed.
 */
const SHUTDOWN_GRACE = Duration.millis(300);

/**
 * A Node child that runs a script, with no standard input.
 */
const node = (script: string) => {
  return ChildProcess.make('node', ['-e', script], {
    forceKillAfter: SHUTDOWN_GRACE,
    stdin: 'ignore',
  });
};

// A live clock, since a timeout never fires on the test clock.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('runBoundedProcess', (it) => {
  it.effect('returns the exit code and both outputs of a process that exits within the deadline', () => {
    return Effect.gen(function* () {
      const run = yield* runBoundedProcess(node(`process.stdout.write('out'); process.stderr.write('err'); process.exitCode = 3;`), Duration.seconds(20));

      assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(3));
      assert.strictEqual(run.stdout, 'out');
      assert.strictEqual(run.stderr, 'err');
    });
  });

  it.effect(
    'fails as timed out after the deadline, once a process that ignores SIGTERM is killed after its grace',
    () => {
      return Effect.gen(function* () {
        const started = yield* Clock.currentTimeMillis;

        const failure = yield* runBoundedProcess(node(`process.on('SIGTERM', () => {}); setInterval(() => {}, 1000);`), Duration.millis(400)).pipe(Effect.flip);

        const elapsed = (yield* Clock.currentTimeMillis) - started;

        assert.instanceOf(failure, ProcessUnfinished);
        assert.instanceOf(failure.reason, ProcessTimedOut);
        assert.strictEqual(Duration.toMillis(failure.reason.after), 400);
        assert.isAtLeast(elapsed, 400 + Duration.toMillis(SHUTDOWN_GRACE) - 50);
        assert.isBelow(elapsed, Duration.toMillis(CASE_TIMEOUT));
      });
    },
    {
      timeout: Duration.toMillis(CASE_TIMEOUT),
    },
  );

  it.effect('fails as signalled, naming the signal and what the process wrote', () => {
    return Effect.gen(function* () {
      const failure = yield* runBoundedProcess(node(`process.stdout.write('before', () => process.kill(process.pid, 'SIGTERM')); setInterval(() => {}, 1000);`), Duration.seconds(20)).pipe(Effect.flip);

      assert.instanceOf(failure.reason, ProcessSignalled);
      assert.strictEqual(failure.reason.signal, 'SIGTERM');
      assert.strictEqual(failure.reason.stdout, 'before');
      assert.include(failure.message, 'SIGTERM');
    });
  });

  it.effect('fails as not started, keeping the platform error, when the command cannot be run', () => {
    return Effect.gen(function* () {
      const failure = yield* runBoundedProcess(
        ChildProcess.make('atlas-no-such-tool', {
          forceKillAfter: SHUTDOWN_GRACE,
          stdin: 'ignore',
        }),
        Duration.seconds(20),
      ).pipe(Effect.flip);

      assert.instanceOf(failure.reason, ProcessNotStarted);
      assert.include(failure.message, failure.reason.message);
    });
  });
});
