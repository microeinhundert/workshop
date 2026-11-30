import { Effect, Filter, type PlatformError, Predicate, Result, Schema, Stream } from 'effect';
import { type ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * How a process ended: its exit code, and everything it wrote to standard output and to standard error.
 */
export interface ProcessRun {
  readonly exitCode: ChildProcessSpawner.ExitCode;
  readonly stderr: string;
  readonly stdout: string;
}

/**
 * A process that was started and read to the end of its output, but ended with no exit code: a signal killed it. It names
 * the signal (`SIGKILL`) and keeps what the process wrote and the platform's error as its cause, for the report of whoever
 * ran it.
 */
export class ProcessSignalled extends Schema.TaggedError<
  ProcessSignalled,
  {
    readonly brand: unique symbol;
  }
>()('ProcessSignalled', {
  cause: Schema.Defect(),
  message: Schema.String,
  signal: Schema.String,
  stderr: Schema.String,
  stdout: Schema.String,
}) {}

/**
 * What the spawner's `exitCode` failure says of a process a signal ended: the Node child ended with no code, and the
 * spawner reports the signal only in the message of the cause of an unclassified `exitCode` system error.
 */
const SIGNAL_MESSAGE = /^Process interrupted due to receipt of signal: '(?<signal>[A-Z0-9]+)'$/u;

/**
 * Passes a failure of the exit of a process that a signal ended, with the signal; any other failure (a stdin stream that
 * failed, a child that was lost) fails the filter and stays the platform's error.
 */
const signalled = Filter.make((failure: PlatformError.PlatformError) => {
  const { reason } = failure;

  if (!Predicate.isTagged(reason, 'Unknown') || reason.method !== 'exitCode' || !Predicate.isError(reason.cause)) {
    return Result.fail(failure);
  }

  const { signal } = SIGNAL_MESSAGE.exec(reason.cause.message)?.groups ?? {};

  if (Predicate.isUndefined(signal)) {
    return Result.fail(failure);
  }

  return Result.succeed({
    failure,
    signal,
  });
});

/**
 * Everything a stream of process output carried, as text.
 */
const collectText = (stream: ChildProcessSpawner.ChildProcessHandle['stdout']) => {
  return stream.pipe(Stream.decodeText, Stream.mkString);
};

/**
 * Runs a command to its end and returns its exit code with both outputs. The only place that spawns a process and holds
 * its handle: the handle is scoped to this call, which stops the process when the call is interrupted (it needs no scope
 * from its caller), and standard output and standard error are read to their end at once, so a child that writes more
 * than a pipe holds to either of them is never blocked. A command whose standard output or standard error is not piped
 * (`'ignore'`, `'inherit'`) yields an empty text for it.
 *
 * Fails with the platform's error when the command cannot be run (or its exit cannot be observed), and with
 * `ProcessSignalled`, which names the signal and carries what the process wrote, when a signal ended it. What a non-zero exit code means is the caller's to decide.
 *
 * It returns when both pipes have closed, then reads the exit code. A tool that exits and leaves a descendant holding one
 * of its pipes keeps the call waiting, as it does a raw read; bound the call with `Effect.timeout` for a tool that may do
 * that. The service's own `exitCode` helper returns on exit, and discards the output.
 */
export const runProcess = Effect.fn('runProcess')(function* (command: ChildProcess.Command) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const handle = yield* childProcessSpawner.spawn(command);

  const [stdout, stderr] = yield* Effect.all([collectText(handle.stdout), collectText(handle.stderr)], {
    concurrency: 'unbounded',
  });

  const exitCode = yield* Effect.catchFilter(handle.exitCode, signalled, ({ failure, signal }) => {
    return Effect.fail(
      ProcessSignalled.make({
        cause: failure,
        message: `Process was ended by ${signal}: ${failure.message}`,
        signal,
        stderr,
        stdout,
      }),
    );
  });

  const run: ProcessRun = {
    exitCode,
    stderr,
    stdout,
  };

  return run;
}, Effect.scoped);
