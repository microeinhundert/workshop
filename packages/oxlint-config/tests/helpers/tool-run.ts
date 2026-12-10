import { Effect, Stream } from 'effect';
import { type ChildProcess, ChildProcessSpawner } from 'effect/process';

/**
 * The exit code and both outputs of one run of a tool.
 */
export interface ToolRun {
  readonly exitCode: ChildProcessSpawner.ExitCode;
  readonly stderr: string;
  readonly stdout: string;
}

/**
 * Everything a stream of a tool's output carried, as text.
 */
const collectText = (stream: ChildProcessSpawner.ChildProcessHandle['stdout']) => {
  return stream.pipe(Stream.decodeText, Stream.mkString);
};

/**
 * Runs a command to its end and returns its exit code and both of its outputs. Both are read to their end at once, so
 * neither pipe fills, and the exit code after them, as `runProcess` of `@microeinhundert/effect-kit` does, which this
 * package lints and so cannot depend on; a test that fails on the run shows the exit code and the standard error, not
 * only a missing substring.
 */
export const toolRun = Effect.fn('toolRun')(function* (command: ChildProcess.Command) {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const handle = yield* childProcessSpawner.spawn(command);

  const [stdout, stderr] = yield* Effect.all([collectText(handle.stdout), collectText(handle.stderr)], {
    concurrency: 2,
  });

  const exitCode = yield* handle.exitCode;

  const run: ToolRun = {
    exitCode,
    stderr,
    stdout,
  };

  return run;
}, Effect.scoped);
