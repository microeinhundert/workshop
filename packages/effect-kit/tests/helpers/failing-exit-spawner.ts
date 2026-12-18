import { Effect, Function, type PlatformError, Sink, Stream } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

/**
 * A spawner whose process starts, ends with no output and whose exit cannot be observed: its `exitCode` and
 * `exitStatus` fail with the given error.
 */
export const failingExitSpawner = (failure: PlatformError.PlatformError) => {
  return ChildProcessSpawner.make(() => {
    return Effect.succeed(
      ChildProcessSpawner.makeHandle({
        all: Stream.empty,
        exitCode: Effect.fail(failure),
        exitStatus: Effect.fail(failure),
        getInputFd: Function.constant(Sink.drain),
        getOutputFd: Function.constant(Stream.empty),
        isRunning: Effect.succeed(false),
        kill: Function.constant(Effect.void),
        pid: ChildProcessSpawner.ProcessId(1),
        stderr: Stream.empty,
        stdin: Sink.drain,
        stdout: Stream.empty,
        unref: Effect.succeed(Effect.void),
      }),
    );
  });
};
