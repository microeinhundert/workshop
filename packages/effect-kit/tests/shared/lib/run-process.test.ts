import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Duration, Effect, Ref } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { ProcessSignalled, runProcess } from '#src/shared/lib/run-process.ts';

/**
 * More than a pipe buffer holds (64 KiB on Linux, 16 KiB elsewhere).
 */
const MEBIBYTE = 1024 * 1024;

/**
 * How long a case gets before it counts as a hang.
 */
const CASE_TIMEOUT = Duration.seconds(30);

/**
 * How long a child gets to stop when its run is interrupted before it is killed.
 */
const SHUTDOWN_GRACE = Duration.seconds(2);

/**
 * A Node child that runs a script, with no standard input.
 */
const node = (script: string) => {
  return ChildProcess.make('node', ['-e', script], {
    forceKillAfter: SHUTDOWN_GRACE,
    stdin: 'ignore',
  });
};

/**
 * A spawner that spawns as the one in the context does and records the process id of every handle it hands out.
 */
const recordingSpawner = Effect.fnUntraced(function* (pids: Ref.Ref<readonly number[]>) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  return ChildProcessSpawner.make((command) => {
    return Effect.tap(childProcessSpawner.spawn(command), (handle) => {
      return Ref.update(pids, (known) => {
        return [...known, handle.pid];
      });
    });
  });
});

// A live clock, since the timeout of the interrupt case never fires on the test clock.
layer(NodeServices.layer, {
  excludeTestServices: true,
})('runProcess', (it) => {
  it.effect(
    'returns the output of a child that fills the standard error pipe',
    () => {
      return Effect.gen(function* () {
        const run = yield* runProcess(node(`process.stderr.write('e'.repeat(${MEBIBYTE})); process.stdout.write('result');`));

        assert.strictEqual(run.stdout, 'result');
        assert.strictEqual(run.stderr.length, MEBIBYTE);
        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(0));
      });
    },
    {
      timeout: Duration.toMillis(CASE_TIMEOUT),
    },
  );

  it.effect(
    'returns the output of a child that fills the standard output pipe',
    () => {
      return Effect.gen(function* () {
        const run = yield* runProcess(node(`process.stdout.write('o'.repeat(${MEBIBYTE})); process.stderr.write('warning'); process.exitCode = 3;`));

        assert.strictEqual(run.stdout.length, MEBIBYTE);
        assert.strictEqual(run.stderr, 'warning');
        assert.strictEqual(run.exitCode, ChildProcessSpawner.ExitCode(3));
      });
    },
    {
      timeout: Duration.toMillis(CASE_TIMEOUT),
    },
  );

  it.effect(
    'fails when the command cannot be run',
    () => {
      return Effect.gen(function* () {
        const failure = yield* runProcess(
          ChildProcess.make('studio-no-such-tool', {
            forceKillAfter: SHUTDOWN_GRACE,
            stdin: 'ignore',
          }),
        ).pipe(Effect.flip);

        assert.strictEqual(failure._tag, 'PlatformError');
      });
    },
    {
      timeout: Duration.toMillis(CASE_TIMEOUT),
    },
  );

  it.effect(
    'fails with what a child wrote when a signal ended it',
    () => {
      return Effect.gen(function* () {
        const failure = yield* runProcess(node(`process.stdout.write('before', () => process.stderr.write('warning', () => process.kill(process.pid, 'SIGKILL')));`)).pipe(Effect.flip);

        assert.instanceOf(failure, ProcessSignalled);
        assert.strictEqual(failure.stdout, 'before');
        assert.strictEqual(failure.stderr, 'warning');
      });
    },
    {
      timeout: Duration.toMillis(CASE_TIMEOUT),
    },
  );

  it.effect(
    'names the signal that ended a child',
    () => {
      return Effect.gen(function* () {
        const failure = yield* runProcess(node(`process.kill(process.pid, 'SIGTERM'); setInterval(() => {}, 1000);`)).pipe(Effect.flip);

        assert.instanceOf(failure, ProcessSignalled);
        assert.strictEqual(failure.signal, 'SIGTERM');
        assert.include(failure.message, 'SIGTERM');
        assert.isDefined(failure.cause);
      });
    },
    {
      timeout: Duration.toMillis(CASE_TIMEOUT),
    },
  );

  it.effect(
    'stops a long-running child when the call is interrupted',
    () => {
      return Effect.gen(function* () {
        const pids = yield* Ref.make<readonly number[]>([]);
        const recording = yield* recordingSpawner(pids);

        const outcome = yield* runProcess(node('setInterval(() => {}, 1000);')).pipe(Effect.timeout(Duration.millis(500)), Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, recording), Effect.flip);

        const recorded = yield* Ref.get(pids);
        assert.strictEqual(outcome._tag, 'TimeoutError');
        assert.strictEqual(recorded.length, 1);

        const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

        // `kill -0` exits with an error for a process that is gone.
        const probe = yield* childProcessSpawner.exitCode(
          ChildProcess.make('kill', ['-0', `${recorded[0]}`], {
            forceKillAfter: SHUTDOWN_GRACE,
            stderr: 'ignore',
            stdin: 'ignore',
            stdout: 'ignore',
          }),
        );

        assert.notStrictEqual(probe, ChildProcessSpawner.ExitCode(0));
      });
    },
    {
      timeout: Duration.toMillis(CASE_TIMEOUT),
    },
  );
});
