// @node-only: runs or signals a child process, which only Node can.

import { Duration, Effect, type PlatformError, Predicate, Stream } from 'effect';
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
 * One of a started process's outputs.
 */
type ProcessOutput = ChildProcessSpawner.ChildProcessHandle['stdout'];

/**
 * Everything a stream of process output carried, as text.
 */
const collectText = (stream: ProcessOutput) => {
  return stream.pipe(Stream.decodeText, Stream.mkString);
};

/**
 * How long the outputs of a process that has exited are still read where something else holds them open. What the
 * process itself wrote is in the pipe then and takes a turn or two of the event loop to arrive; it is several short
 * waits and not one, since the timer of one wait may fire before the pipe is read where the loop was held up.
 */
const LAST_OUTPUT = Effect.sleep(Duration.millis(50)).pipe(
  Effect.repeat({
    times: 4,
  }),
);

/**
 * What a stream of the given process's output carried, as text, until the stream ends or the process has exited,
 * whichever comes first. The bytes are cut and not the text, so what a character cut in two reads as does not depend on
 * what holds the output open.
 */
const collectTextUntilExit = (handle: ChildProcessSpawner.ChildProcessHandle) => {
  return (stream: ProcessOutput) => {
    return collectText(Stream.interruptWhen(stream, Effect.andThen(handle.exitStatus, LAST_OUTPUT)));
  };
};

/**
 * What a started process left: both outputs as the given function reads each, then its exit status.
 */
const finish = Effect.fnUntraced(function* (handle: ChildProcessSpawner.ChildProcessHandle, collect: (stream: ProcessOutput) => Effect.Effect<string, PlatformError.PlatformError>) {
  const [stdout, stderr] = yield* Effect.all([collect(handle.stdout), collect(handle.stderr)], {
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
 * it does a raw read: run a command of someone else's choosing with `runProcessUntilExit`, or bound the call with
 * `runBoundedProcess`. The service's own `exitCode` helper returns on exit, and discards the output.
 */
export const runProcess = Effect.fn('runProcess')(function* (command: ChildProcess.Command) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const handle = yield* childProcessSpawner.spawn(command);

  return yield* finish(handle, collectText);
}, Effect.scoped);

/**
 * `runProcess` that returns once the command itself has exited, though a program it started and left behind (a daemon,
 * a background job) still holds one of its outputs open: what the command wrote is there, what the other program
 * writes afterwards is not read. For a command the caller did not choose, such as a linter or a test command of a
 * project.
 *
 * What it left behind in its own process group is stopped as the call ends, which is what the spawner does after every
 * command; a program that made a group of its own, as a daemon does, runs on. The pipe it holds may then keep this
 * program's event loop alive, so a command line that calls this ends its process itself (`exitProcess` of
 * `@microeinhundert/kit-foundation`).
 */
export const runProcessUntilExit = Effect.fn('runProcessUntilExit')(function* (command: ChildProcess.Command) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const handle = yield* childProcessSpawner.spawn(command);

  return yield* finish(handle, collectTextUntilExit(handle));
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

  return yield* finish(handle, collectText).pipe(
    Effect.catchTag('PlatformError', (error) => {
      return ProcessLost.make({
        cause: error,
        message: error.message,
      });
    }),
  );
}, Effect.scoped);
