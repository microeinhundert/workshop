import { Effect, Schema, Stream } from 'effect';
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
 * A process that was started and read to the end of its output, but ended with no exit code: a signal killed it. What it
 * wrote is kept, for the report of whoever ran it.
 */
export class ProcessSignalled extends Schema.TaggedError<
  ProcessSignalled,
  {
    readonly brand: unique symbol;
  }
>()('ProcessSignalled', {
  message: Schema.String,
  stderr: Schema.String,
  stdout: Schema.String,
}) {}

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
 * Fails with the platform's error when the command cannot be run, and with `ProcessSignalled`, which carries what the
 * process wrote, when a signal ended it. What a non-zero exit code means is the caller's to decide.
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

  const exitCode = yield* Effect.mapError(handle.exitCode, (cause) => {
    return ProcessSignalled.make({
      message: cause.message,
      stderr,
      stdout,
    });
  });

  return {
    exitCode,
    stderr,
    stdout,
  } satisfies ProcessRun;
}, Effect.scoped);
