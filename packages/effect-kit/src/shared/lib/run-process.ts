// @node-only: runs or signals a child process, which only Node can.

import { Duration, Effect, Predicate, Ref, Stream, String } from 'effect';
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
 * How long the output of a process is read on after it exited where a child it left still holds a pipe: long enough for
 * what the process itself wrote, which waits in the pipe, and short enough to be no wait.
 */
const DRAIN_LIMIT = Duration.millis(250);

/**
 * Both outputs of a started process, to their end.
 */
const outputsUntilClosed = (handle: ChildProcessSpawner.ChildProcessHandle) => {
  return Effect.all([collectText(handle.stdout), collectText(handle.stderr)], {
    concurrency: 'unbounded',
  });
};

/**
 * Appends everything a stream of process output carries to the given text, as it comes.
 */
const appendText = (stream: ChildProcessSpawner.ChildProcessHandle['stdout'], text: Ref.Ref<string>) => {
  return stream.pipe(
    Stream.decodeText,
    Stream.runForEach((chunk) => {
      return Ref.update(text, String.concat(chunk));
    }),
  );
};

/**
 * Both outputs of a started process as far as they were written when it exited: to their end where they close, else
 * what {@link DRAIN_LIMIT} after the exit gives, since a child the process left may hold a pipe for as long as it runs.
 */
const outputsUntilExit = Effect.fnUntraced(function* (handle: ChildProcessSpawner.ChildProcessHandle) {
  const stdout = yield* Ref.make('');
  const stderr = yield* Ref.make('');

  const reading = Effect.all([appendText(handle.stdout, stdout), appendText(handle.stderr, stderr)], {
    concurrency: 'unbounded',
    discard: true,
  });

  // The first to end decides, a failed read too: the process could else fill the pipe nobody reads and never exit.
  yield* Effect.raceFirst(reading, Effect.andThen(handle.exitStatus, Effect.sleep(DRAIN_LIMIT)));

  return yield* Effect.all([Ref.get(stdout), Ref.get(stderr)], {
    concurrency: 1,
  });
});

/**
 * How far the output of a process is read: until both pipes have `closed`, or until its `exit`, whatever a child it
 * left behind still holds.
 */
type ReadUntil = 'closed' | 'exit';

/**
 * How a bounded run reads its process.
 */
export interface ProcessReading {
  readonly readUntil?: ReadUntil;
}

/**
 * Both outputs of a started process, read as far as the caller asks.
 */
const outputsOf = (handle: ChildProcessSpawner.ChildProcessHandle, readUntil: ReadUntil) => {
  if (readUntil !== 'exit') {
    return outputsUntilClosed(handle);
  }

  return outputsUntilExit(handle);
};

/**
 * What a started process left: both outputs, read as far as the caller asks, then its exit status.
 */
const finish = Effect.fnUntraced(function* (handle: ChildProcessSpawner.ChildProcessHandle, readUntil: ReadUntil) {
  const [stdout, stderr] = yield* outputsOf(handle, readUntil);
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
