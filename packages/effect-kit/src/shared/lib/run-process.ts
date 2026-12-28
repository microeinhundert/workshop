// @node-only: runs or signals a child process, which only Node can.

import { Duration, Effect, Function, Number, Predicate, Ref, Stream } from 'effect';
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
 * The time between two looks at whether an output of a process that has exited still brings something.
 */
const LOOK_INTERVAL = Duration.millis(50);

/**
 * How many looks in a row find nothing new before an output counts as read to where the process left it.
 */
const QUIET_LOOKS = 5;

/**
 * How many looks an output gets at most, which only one that another program goes on writing to uses up. What the
 * process itself wrote is in the pipe and in Node's buffers when it exits, no more than these hold, and the event loop
 * reads from the pipe between any two looks, so this many reads have passed all of it.
 */
const MOST_LOOKS = 40;

/**
 * Waits until an output has been quiet for {@link QUIET_LOOKS} looks in a row, or has had {@link MOST_LOOKS}. The given
 * count is that of the quiet looks since the output last brought something, whose reader sets it back to none. It
 * counts looks and not time, since the timer of one long wait may fire before the pipe is read where the event loop was
 * held up.
 */
const untilQuiet = (quietLooks: Ref.Ref<number>) => {
  return Ref.updateAndGet(quietLooks, Number.increment).pipe(
    Effect.delay(LOOK_INTERVAL),
    Effect.repeat({
      times: MOST_LOOKS - 1,
      until: Number.isGreaterThanOrEqualTo(QUIET_LOOKS),
    }),
  );
};

/**
 * An output of the given process as far as the caller reads it: to its end, or until the process has exited and the
 * output is quiet, whichever comes first. The bytes are cut and not the text, so what a character cut in two reads as
 * does not depend on what holds the output open.
 */
const readOutput = (handle: ChildProcessSpawner.ChildProcessHandle, stream: ProcessOutput, readUntil: ReadUntil) => {
  if (readUntil !== 'exit') {
    return stream;
  }

  return Ref.make(0).pipe(
    Effect.map((quietLooks) => {
      return stream.pipe(Stream.tap(Function.constant(Ref.set(quietLooks, 0))), Stream.interruptWhen(Effect.andThen(handle.exitStatus, untilQuiet(quietLooks))));
    }),
    Stream.unwrap,
  );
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
