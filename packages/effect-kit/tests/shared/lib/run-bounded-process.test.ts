import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE } from '@microeinhundert/effect-kit';
import { Duration, Effect, PlatformError } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { ProcessLost, ProcessNotStarted, ProcessSignalled, ProcessTimedOut, ProcessUnfinished } from '#src/shared/lib/process-failures.ts';
import { runBoundedProcess } from '#src/shared/lib/run-bounded-process.ts';
import { failingExitSpawner, failingOutputSpawner } from '#tests/helpers/failing-exit-spawner.ts';

/**
 * How long a case gets before it counts as a hang.
 */
const CASE_TIMEOUT = Duration.seconds(30);

/**
 * A Node child that runs a script, with no standard input.
 */
const node = (script: string) => {
  return ChildProcess.make('node', ['-e', script], {
    forceKillAfter: PROCESS_GRACE,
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

  it.effect('runs a process to its end under an infinite deadline, for a command whose length is unbounded by nature', () => {
    return Effect.gen(function* () {
      const run = yield* runBoundedProcess(node(`process.stdout.write('done');`), Duration.infinity);

      assert.strictEqual(run.stdout, 'done');
    });
  });

  it.effect(
    'fails as timed out after the deadline, once a process that ignores SIGTERM is killed after its grace',
    () => {
      return Effect.gen(function* () {
        const [elapsed, failure] = yield* runBoundedProcess(node(`process.on('SIGTERM', () => {}); setInterval(() => {}, 1000);`), Duration.millis(400)).pipe(Effect.flip, Effect.timed);
        assert.instanceOf(failure, ProcessUnfinished);
        assert.instanceOf(failure.reason, ProcessTimedOut);
        assert.strictEqual(Duration.toMillis(failure.reason.after), 400);
        assert.isAtLeast(Duration.toMillis(elapsed), 400 + Duration.toMillis(PROCESS_GRACE) - 50);
        assert.isBelow(Duration.toMillis(elapsed), Duration.toMillis(CASE_TIMEOUT));
      });
    },
    {
      timeout: Duration.toMillis(CASE_TIMEOUT),
    },
  );

  it.effect(
    'returns once the process has exited, with what it wrote, though a child it left holds its output, when it reads until the exit',
    () => {
      return Effect.gen(function* () {
        const leaving = ChildProcess.make('sh', ['-c', 'echo out; echo err >&2; sleep 20 &'], {
          forceKillAfter: PROCESS_GRACE,
          stdin: 'ignore',
        });

        const [elapsed, run] = yield* runBoundedProcess(leaving, Duration.seconds(15), {
          readUntil: 'exit',
        }).pipe(Effect.timed);

        assert.deepStrictEqual([run.exitCode, run.stdout, run.stderr], [ChildProcessSpawner.ExitCode(0), 'out\n', 'err\n']);
        assert.isBelow(Duration.toMillis(elapsed), Duration.toMillis(Duration.seconds(10)));
      });
    },
    {
      timeout: Duration.toMillis(CASE_TIMEOUT),
    },
  );

  it.effect('returns the whole output of a process that fills both pipes, when it reads until the exit', () => {
    return Effect.gen(function* () {
      const size = 200_000;

      const run = yield* runBoundedProcess(node(`process.stdout.write('o'.repeat(${size})); process.stderr.write('e'.repeat(${size})); process.exitCode = 3;`), Duration.seconds(20), {
        readUntil: 'exit',
      });

      assert.deepStrictEqual([run.exitCode, run.stdout.length, run.stderr.length], [ChildProcessSpawner.ExitCode(3), size, size]);
    });
  });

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
          forceKillAfter: PROCESS_GRACE,
          stdin: 'ignore',
        }),
        Duration.seconds(20),
      ).pipe(Effect.flip);

      assert.instanceOf(failure.reason, ProcessNotStarted);
      assert.include(failure.message, failure.reason.message);
      assert.isDefined(failure.reason.cause);
      assert.strictEqual(PlatformError.isPlatformError(failure.reason.cause), true);
    });
  });

  it.effect('fails as lost, not as not started, when a process that started cannot be observed to its end', () => {
    return Effect.gen(function* () {
      const lost = PlatformError.systemError({
        _tag: 'Unknown',
        cause: new Error('Process was lost'),
        method: 'exitStatus',
        module: 'ChildProcess',
      });

      const failure = yield* runBoundedProcess(node(''), Duration.seconds(20)).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, failingExitSpawner(lost)), Effect.flip);

      assert.instanceOf(failure.reason, ProcessLost);
      assert.strictEqual(failure.reason.cause, lost);
      assert.include(failure.message, lost.message);
    });
  });

  it.effect('fails as lost at once, not at the deadline, when the output of a process that still runs cannot be read until its exit', () => {
    return Effect.gen(function* () {
      const lost = PlatformError.systemError({
        _tag: 'Unknown',
        cause: new Error('Pipe was lost'),
        method: 'stdout',
        module: 'ChildProcess',
      });

      const failure = yield* runBoundedProcess(node(''), Duration.seconds(2), {
        readUntil: 'exit',
      }).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, failingOutputSpawner(lost)), Effect.flip);

      assert.instanceOf(failure.reason, ProcessLost);
      assert.strictEqual(failure.reason.cause, lost);
    });
  });
});
