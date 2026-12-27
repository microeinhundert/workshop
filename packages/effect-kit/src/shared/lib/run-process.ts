// @node-only: runs or signals a child process, which only Node can.

import { Duration, Effect, Predicate, Stream } from 'effect';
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
 * How far the outputs of a process are read: until both pipes have `closed`, or until its `exit`, whatever a program
 * it left behind still holds.
 */
type ReadUntil = 'closed' | 'exit';

/**
 * How a bounded run reads its process: until both pipes have closed where it does not say.
 */
export interface ProcessReading {
  readonly readUntil?: ReadUntil;
}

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
 * An output of the given process as far as the caller reads it: to its end, or until the process has exited, whichever
 * comes first. The bytes are cut and not the text, so what a character cut in two reads as does not depend on what
 * holds the output open.
 */
const readOutput = (handle: ChildProcessSpawner.ChildProcessHandle, stream: ProcessOutput, readUntil: ReadUntil) => {
  if (readUntil !== 'exit') {
    return stream;
  }

  return Stream.interruptWhen(stream, Effect.andThen(handle.exitStatus, LAST_OUTPUT));
};

/**
 * Everything a stream of process output carried, as text.
 */
const collectText = (stream: ProcessOutput) => {
  return stream.pipe(Stream.decodeText, Stream.mkString);
};

/**
 * What a started process left: both outputs, read at once and as far as the caller asks, then its exit status.
 */
const finish = Effect.fnUntraced(function* (handle: ChildProcessSpawner.ChildProcessHandle, readUntil: ReadUntil) {
  const [stdout, stderr] = yield* Effect.all([collectText(readOutput(handle, handle.stdout, readUntil)), collectText(readOutput(handle, handle.stderr, readUntil))], {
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
 * it does a raw read: run a command of someone else's choosing with `runBoundedProcess` and `readUntil: 'exit'`. The
 * service's own `exitCode` helper returns on exit, and discards the output.
 */
export const runProcess = Effect.fn('runProcess')(function* (command: ChildProcess.Command) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const handle = yield* childProcessSpawner.spawn(command);

  return yield* finish(handle, 'closed');
}, Effect.scoped);

/**
 * `runProcess` with the platform's failures told apart by when they happen, for `runBoundedProcess`: a command that
 * cannot be started fails with `ProcessNotStarted`, a started process whose end or output cannot be observed with
 * `ProcessLost`, and a signal with `ProcessSignalled`. It reads the output as far as the caller asks. Not exported by
 * the package.
 */
export const runProcessStaged = Effect.fn('runProcessStaged')(function* (command: ChildProcess.Command, { readUntil = 'closed' }: ProcessReading) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;

  const handle = yield* Effect.mapError(childProcessSpawner.spawn(command), (error) => {
    return ProcessNotStarted.make({
      cause: error,
      message: error.message,
    });
  });

  return yield* finish(handle, readUntil).pipe(
    Effect.catchTag('PlatformError', (error) => {
      return ProcessLost.make({
        cause: error,
        message: error.message,
      });
    }),
  );
}, Effect.scoped);
