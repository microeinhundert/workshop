import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { PROCESS_GRACE } from '@microeinhundert/effect-kit';
import { ByteSize, Deferred, Duration, Effect, Fiber, PlatformError, Ref } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { ProcessSignalled } from '#src/shared/lib/process-failures.ts';
import { runProcess } from '#src/shared/lib/run-process.ts';
import { signalProcess } from '#src/shared/lib/signal-process.ts';
import { failingExitSpawner } from '#tests/helpers/failing-exit-spawner.ts';

/**
 * More than a pipe buffer holds (64 KiB on Linux, 16 KiB elsewhere).
 */
const MEBIBYTE = ByteSize.toNumberUnsafe(ByteSize.mebibytes(1));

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

/**
 * A failure of the exit of a process, of the given kind and operation, with the given cause.
 */
const exitFailure = (tag: PlatformError.SystemErrorTag, method: string, cause: unknown) => {
  return PlatformError.systemError({
    _tag: tag,
    cause,
    method,
    module: 'ChildProcess',
  });
};

/**
 * The failure of `runProcess` when the exit of the process fails with the given error.
 */
const failureOfExit = (failure: PlatformError.PlatformError) => {
  return runProcess(node('')).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, failingExitSpawner(failure)), Effect.flip);
};

// A live clock, since the sleep before the interrupt of the interrupt case never ends on the test clock.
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

  it.effect('returns the id of the process it ran, which a detached child leads as its own group', () => {
    return Effect.gen(function* () {
      const run = yield* runProcess(node('process.stdout.write(String(process.pid))'));

      assert.strictEqual(run.stdout, `${run.pid}`);
    });
  });

  it.effect(
    'fails when the command cannot be run',
    () => {
      return Effect.gen(function* () {
        const failure = yield* runProcess(
          ChildProcess.make('atlas-no-such-tool', {
            forceKillAfter: PROCESS_GRACE,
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
      });
    },
    {
      timeout: Duration.toMillis(CASE_TIMEOUT),
    },
  );

  it.effect(
    'keeps the platform error of an exit that could not be observed',
    () => {
      return Effect.gen(function* () {
        const lost = exitFailure('Unknown', 'exitCode', new Error('Process was lost'));
        const failure = yield* failureOfExit(lost);

        assert.strictEqual(failure, lost);
      });
    },
    {
      timeout: Duration.toMillis(CASE_TIMEOUT),
    },
  );

  it.effect(
    'hands over the id of the process while it runs, and says how it ended',
    () => {
      return Effect.gen(function* () {
        const failure = yield* runProcess(node('setInterval(() => {}, 1000);'), (pid) => {
          // Only a process that runs can be ended.
          return signalProcess({
            group: true,
            id: pid,
            signal: 'SIGKILL',
          });
        }).pipe(Effect.flip);

        assert.instanceOf(failure, ProcessSignalled);
        assert.strictEqual(failure.signal, 'SIGKILL');
      });
    },
    {
      timeout: Duration.toMillis(CASE_TIMEOUT),
    },
  );

  it.effect(
    'fails with the failure of the hand-over and stops the process',
    () => {
      return Effect.gen(function* () {
        const handed = yield* Deferred.make<number>();

        const failure = yield* runProcess(node('setInterval(() => {}, 1000);'), (pid) => {
          return Deferred.succeed(handed, pid).pipe(Effect.andThen(Effect.fail('not recorded')));
        }).pipe(Effect.flip);

        const id = yield* Deferred.await(handed);

        const outcome = yield* signalProcess({
          group: true,
          id,
          signal: 'probe',
        });

        assert.strictEqual(failure, 'not recorded');
        assert.strictEqual(outcome, 'gone');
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

        const running = yield* runProcess(node('setInterval(() => {}, 1000);')).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, recording), Effect.forkChild);

        yield* Effect.sleep(Duration.millis(500));
        yield* Fiber.interrupt(running);

        const recorded = yield* Ref.get(pids);
        assert.strictEqual(recorded.length, 1);

        // `kill -0` exits with an error for a process that is gone.
        const probe = yield* runProcess(
          ChildProcess.make('kill', ['-0', `${recorded[0]}`], {
            forceKillAfter: PROCESS_GRACE,
            stderr: 'ignore',
            stdin: 'ignore',
            stdout: 'ignore',
          }),
        );

        assert.notStrictEqual(probe.exitCode, ChildProcessSpawner.ExitCode(0));
      });
    },
    {
      timeout: Duration.toMillis(CASE_TIMEOUT),
    },
  );
});
