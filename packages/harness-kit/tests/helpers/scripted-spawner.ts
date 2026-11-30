import { Deferred, Effect, Function, PlatformError, Sink, Stream } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

/**
 * A spawner whose every process has the given standard output and standard error and whose exit is the given effect;
 * each spawn first runs `spawned`.
 */
const spawnerOf = (exitCode: Effect.Effect<ChildProcessSpawner.ExitCode, PlatformError.PlatformError>, output: Stream.Stream<Uint8Array, PlatformError.PlatformError>, spawned: Effect.Effect<unknown> = Effect.void) => {
  return ChildProcessSpawner.make(() => {
    return Effect.as(
      spawned,
      ChildProcessSpawner.makeHandle({
        all: output,
        exitCode,
        getInputFd: () => {
          return Sink.drain;
        },
        getOutputFd: Function.constant(output),
        isRunning: Effect.succeed(true),
        kill: () => {
          return Effect.void;
        },
        pid: ChildProcessSpawner.ProcessId(1),
        stderr: output,
        stdin: Sink.drain,
        stdout: output,
        unref: Effect.succeed(Effect.void),
      }),
    );
  });
};

/**
 * A spawner whose processes never write and never exit, which completes `started` once a process is spawned, so a
 * test moves the clock only once the check waits on it.
 */
export const startedHangingSpawner = (started: Deferred.Deferred<void>) => {
  return spawnerOf(Effect.never, Stream.never, Deferred.succeed(started, undefined));
};

/**
 * What the spawner says of a process that a signal ended.
 */
const SIGNAL_TEXT = "Process interrupted due to receipt of signal: 'SIGKILL'";

/**
 * A failure of the exit of a process, of the given kind, with the given cause.
 */
const exitFailure = (tag: PlatformError.SystemErrorTag, cause: unknown) => {
  return PlatformError.systemError({
    _tag: tag,
    cause,
    method: 'exitCode',
    module: 'ChildProcess',
  });
};

/**
 * A spawner whose processes write nothing and are ended by `SIGKILL`.
 */
export const signalledSpawner = spawnerOf(Effect.fail(exitFailure('Unknown', new Error(SIGNAL_TEXT))), Stream.empty);

/**
 * A spawner whose processes print the given text to standard output, and standard error, and exit with code 0.
 */
export const printingSpawner = (text: string) => {
  return spawnerOf(Effect.succeed(ChildProcessSpawner.ExitCode(0)), Stream.encodeText(Stream.make(text)));
};
