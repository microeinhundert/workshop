// @node-only: runs or signals a child process, which only Node can.

import { Effect, Function, Predicate, Stream } from 'effect';
import { type ChildProcess, ChildProcessSpawner } from 'effect/process';

import { ProcessLost, ProcessNotStarted, ProcessSignalled } from '#src/shared/lib/process-failures.ts';

/**
 * How a process ended: its exit code, and everything it wrote to standard output and to standard error.
 */
export interface ProcessRun {
  readonly exitCode: ChildProcessSpawner.ExitCode;
  /**
   * The id of the process, which is also the id of the process group it led (the spawner starts a command as the leader
   * of its own group on every platform but Windows), so `kill -- -<pid>` signals the process with what it started.
   */
  readonly pid: ChildProcessSpawner.ProcessId;
  readonly stderr: string;
  readonly stdout: string;
}

/**
 * Everything a stream of process output carried, as text.
 */
const collectText = (stream: ChildProcessSpawner.ChildProcessHandle['stdout']) => {
  return stream.pipe(Stream.decodeText, Stream.mkString);
};

/**
 * What a started process left: both outputs to their end, then its exit status.
 */
const finish = Effect.fnUntraced(function* (handle: ChildProcessSpawner.ChildProcessHandle) {
  const [stdout, stderr] = yield* Effect.all([collectText(handle.stdout), collectText(handle.stderr)], {
    concurrency: 'unbounded',
  });

  const status = yield* handle.exitStatus;

  if (Predicate.isTagged(status, 'Signaled')) {
    return yield* ProcessSignalled.make({
      message: `Process was ended by ${status.signal}`,
      signal: status.signal,
      stderr,
      stdout,
    });
  }

  const run: ProcessRun = {
    exitCode: status.code,
    pid: handle.pid,
    stderr,
    stdout,
  };

  return run;
});

/**
 * Runs a command to its end and returns its exit code with both outputs. With `streamProcessLines`, this module is the
 * only place that spawns a process and holds its handle (`runProcessStaged` below spawns too, for `runBoundedProcess`):
 * the handle is scoped to this call, which stops the process when the call is interrupted (it needs no scope from its
 * caller), and standard output and standard error are read to their end at once, so a child that writes more than a
 * pipe holds to either of them is never blocked. A command whose standard output or standard error is not piped
 * (`'ignore'`, `'inherit'`) yields an empty text for it.
 *
 * Fails with the platform's error when the command cannot be run (or its exit cannot be observed), and with
 * `ProcessSignalled`, which names the signal and carries what the process wrote, when a signal ended it. What a
 * non-zero exit code means is the caller's to decide.
 *
 * It returns when both pipes have closed, then reads the exit status, which says whether the process exited with a code
 * or a signal ended it. A tool that exits and leaves a descendant holding one of its pipes keeps the call waiting, as
 * it does a raw read; bound the call with `runBoundedProcess` for a tool that may do that. The service's own `exitCode`
 * helper returns on exit, and discards the output.
 *
 * `onSpawn` is run with the id of the process once it has started, for a caller that must know it while the process
 * runs. A failure of it fails the call and stops the process. The output is read only after it, so it must not wait for
 * something the process does.
 */
export const runProcess = Effect.fn('runProcess')(function* <Failure = never, Requirements = never>(
  command: ChildProcess.Command,
  onSpawn: (pid: ChildProcessSpawner.ProcessId) => Effect.Effect<unknown, Failure, Requirements> = Function.constant(Effect.void),
) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const handle = yield* childProcessSpawner.spawn(command);

  yield* onSpawn(handle.pid);

  return yield* finish(handle);
}, Effect.scoped);

/**
 * `runProcess` with the platform's failures told apart by when they happen, for `runBoundedProcess`: a command that
 * cannot be started fails with `ProcessNotStarted`, a started process whose end or output cannot be observed with
 * `ProcessLost`, and a signal with `ProcessSignalled`. Not exported by the package.
 */
export const runProcessStaged = Effect.fn('runProcessStaged')(function* (command: ChildProcess.Command) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const handle = yield* Effect.mapError(childProcessSpawner.spawn(command), (error) => {
    return ProcessNotStarted.make({
      cause: error,
      message: error.message,
    });
  });

  return yield* finish(handle).pipe(
    Effect.catchTag('PlatformError', (error) => {
      return ProcessLost.make({
        cause: error,
        message: error.message,
      });
    }),
  );
}, Effect.scoped);
