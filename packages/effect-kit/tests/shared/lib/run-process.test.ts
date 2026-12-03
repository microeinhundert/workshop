import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { ByteSize, Duration, Effect, PlatformError, Ref, Sink, Stream } from 'effect';
import { ChildProcess, ChildProcessSpawner } from 'effect/process';

import { ProcessSignalled } from '#src/shared/lib/process-failures.ts';
import { runProcess } from '#src/shared/lib/run-process.ts';

/**
 * More than a pipe buffer holds (64 KiB on Linux, 16 KiB elsewhere).
 */
const MEBIBYTE = ByteSize.toNumberUnsafe(ByteSize.mebibytes(1));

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

/**
 * A spawner whose process ends with no output and whose exit cannot be observed: its `exitCode` fails with the given error.
 */
const failingExitSpawner = (failure: PlatformError.PlatformError) => {
  return ChildProcessSpawner.make(() => {
    return Effect.succeed(
      ChildProcessSpawner.makeHandle({
        all: Stream.empty,
        exitCode: Effect.fail(failure),
        exitStatus: Effect.fail(failure),
        getInputFd: () => {
          return Sink.drain;
        },
        getOutputFd: () => {
          return Stream.empty;
        },
        isRunning: Effect.succeed(false),
        kill: () => {
          return Effect.void;
        },
        pid: ChildProcessSpawner.ProcessId(1),
        stderr: Stream.empty,
        stdin: Sink.drain,
        stdout: Stream.empty,
        unref: Effect.succeed(Effect.void),
      }),
    );
  });
};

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
 * What the spawner says of a process that a signal ended.
 */
const SIGNAL_TEXT = "Process interrupted due to receipt of signal: 'SIGKILL'";

/**
 * The failure of `runProcess` when the exit of the process fails with the given error.
 */
const failureOfExit = (failure: PlatformError.PlatformError) => {
  return runProcess(node('')).pipe(Effect.provideService(ChildProcessSpawner.ChildProcessSpawner, failingExitSpawner(failure)), Effect.flip);
};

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
          ChildProcess.make('atlas-no-such-tool', {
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

        const { cause } = failure;
        const reason = PlatformError.isPlatformError(cause) ? cause.reason : undefined;

        assert.strictEqual(reason?._tag, 'Unknown');
        assert.strictEqual(reason?.method, 'exitCode');
      });
    },
    {
      timeout: Duration.toMillis(CASE_TIMEOUT),
    },
  );

  it.effect(
    'keeps the platform error of an exit that failed for another reason than a signal',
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
    'keeps the platform error of an exit whose cause is no Error, though it says a signal ended it',
    () => {
      return Effect.gen(function* () {
        const bare = exitFailure('Unknown', 'exitCode', SIGNAL_TEXT);
        const failure = yield* failureOfExit(bare);

        assert.strictEqual(failure, bare);
      });
    },
    {
      timeout: Duration.toMillis(CASE_TIMEOUT),
    },
  );

  it.effect(
    'keeps the platform error of a classified exit error, whatever it says',
    () => {
      return Effect.gen(function* () {
        const classified = exitFailure('NotFound', 'exitCode', new Error(SIGNAL_TEXT));
        const failure = yield* failureOfExit(classified);

        assert.strictEqual(failure, classified);
      });
    },
    {
      timeout: Duration.toMillis(CASE_TIMEOUT),
    },
  );

  it.effect(
    'keeps the platform error of a failure of another operation than the exit, whatever it says',
    () => {
      return Effect.gen(function* () {
        const otherMethod = exitFailure('Unknown', 'kill', new Error(SIGNAL_TEXT));
        const failure = yield* failureOfExit(otherMethod);

        assert.strictEqual(failure, otherMethod);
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
