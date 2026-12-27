import { Effect, Function, type PlatformError, Sink, Stream } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

/**
 * How a stand-in process ends and what its standard output carries.
 */
type ProcessEnd = Pick<ChildProcessSpawner.ChildProcessHandle, 'exitCode' | 'exitStatus' | 'stdout'>;

/**
 * A spawner whose every process starts and ends as given, with nothing on its other streams.
 */
const spawnerEnding = (end: ProcessEnd) => {
  return ChildProcessSpawner.make(() => {
    return Effect.succeed(
      ChildProcessSpawner.makeHandle({
        ...end,
        all: Stream.empty,
        getInputFd: Function.constant(Sink.drain),
        getOutputFd: Function.constant(Stream.empty),
        isRunning: Effect.succeed(false),
        kill: Function.constant(Effect.void),
        pid: ChildProcessSpawner.ProcessId(1),
        stderr: Stream.empty,
        stdin: Sink.drain,
        unref: Effect.succeed(Effect.void),
      }),
    );
  });
};

/**
 * A spawner whose process starts, ends with no output and whose exit cannot be observed: its `exitCode` and
 * `exitStatus` fail with the given error.
 */
export const failingExitSpawner = (failure: PlatformError.PlatformError) => {
  return spawnerEnding({
    exitCode: Effect.fail(failure),
    exitStatus: Effect.fail(failure),
    stdout: Stream.empty,
  });
};

/**
 * A spawner whose process starts and never exits, and whose standard output fails to be read with the given error.
 */
export const failingOutputSpawner = (failure: PlatformError.PlatformError) => {
  return spawnerEnding({
    exitCode: Effect.never,
    exitStatus: Effect.never,
    stdout: Stream.fail(failure),
  });
};
