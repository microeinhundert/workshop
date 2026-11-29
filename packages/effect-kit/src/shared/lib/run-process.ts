import { Effect, Stream } from 'effect';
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
 * Everything a stream of process output carried, as text.
 */
const collectText = (stream: ChildProcessSpawner.ChildProcessHandle['stdout']) => {
  return stream.pipe(Stream.decodeText, Stream.mkString);
};

/**
 * Runs a command to its end and returns its exit code with both outputs. The only place that spawns a process and holds
 * its handle: the handle is scoped to this call, and standard output and standard error are read to their end at
 * once, so a child that writes more than a pipe holds to either of them is never blocked. Fails only when the command
 * cannot be run; what a non-zero exit code means is the caller's to decide. A command whose standard output or
 * standard error is not piped (`'ignore'`, `'inherit'`) yields an empty text for it.
 */
export const runProcess = Effect.fn('runProcess')(function* (command: ChildProcess.Command) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const handle = yield* childProcessSpawner.spawn(command);

  const [stdout, stderr] = yield* Effect.all([collectText(handle.stdout), collectText(handle.stderr)], {
    concurrency: 'unbounded',
  });

  const exitCode = yield* handle.exitCode;

  return {
    exitCode,
    stderr,
    stdout,
  } satisfies ProcessRun;
}, Effect.scoped);
