import { Data, Effect, Function, type PlatformError, Sink, Stream } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

/**
 * The constructors of Effect's `ChildProcessSpawner.ExitStatus`, which the platform module does not export.
 */
const ExitStatus = Data.taggedEnum<ChildProcessSpawner.ExitStatus>();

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
 * A spawner whose process starts and whose exit cannot be observed: its `exitCode` and
 * `exitStatus` fail with the given error. Its standard output is empty where none is given.
 */
export const failingExitSpawner = (failure: PlatformError.PlatformError, stdout: ProcessEnd['stdout'] = Stream.empty) => {
  return spawnerEnding({
    exitCode: Effect.fail(failure),
    exitStatus: Effect.fail(failure),
    stdout,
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

/**
 * A spawner whose process has exited with 0 as soon as it started,
 * and whose standard output carries the given text from then on.
 */
export const exitedSpawner = (stdout: Stream.Stream<string>) => {
  const exitCode = ChildProcessSpawner.ExitCode(0);

  return spawnerEnding({
    exitCode: Effect.succeed(exitCode),
    exitStatus: Effect.succeed(
      ExitStatus.Exited({
        code: exitCode,
      }),
    ),
    stdout: Stream.encodeText(stdout),
  });
};
