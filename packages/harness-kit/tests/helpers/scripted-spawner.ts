import { Array, type Duration, Effect, Function, Match, PlatformError, Ref, Sink, Stream } from 'effect';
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
 * A spawner whose processes never write and never exit.
 */
export const hangingSpawner = spawnerOf(Effect.never, Stream.never);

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
 * A spawner that cannot start a process: its spawn fails as Node's does for a program that is not there, before anything
 * runs.
 */
export const unspawnableSpawner = ChildProcessSpawner.make(() => {
  return Effect.fail(
    PlatformError.systemError({
      _tag: 'NotFound',
      method: 'spawn',
      module: 'ChildProcess',
    }),
  );
});

/**
 * A spawner whose processes write nothing and pause for the given time on the test clock before they hang: a test
 * interrupts its caller during that pause, once the process runs.
 */
export const pausingSpawner = (pause: Duration.Duration) => {
  return spawnerOf(Effect.andThen(Effect.sleep(pause), Effect.never), Stream.empty);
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

/**
 * The spawner in context, wrapped to record each command it spawns as its program and arguments joined with spaces: the
 * spawner, and what it recorded so far.
 */
export const recordingSpawner = Effect.gen(function* () {
  const childProcessSpawner = yield* ChildProcessSpawner.ChildProcessSpawner;
  const recorded = yield* Ref.make<readonly string[]>([]);

  const recording = ChildProcessSpawner.make((command) => {
    const line = Match.value(command).pipe(
      Match.tag('StandardCommand', (standard) => {
        return Array.join(Array.map([standard.command, ...standard.args], String), ' ');
      }),
      Match.orElse((other) => {
        return other._tag;
      }),
    );

    return Effect.andThen(Ref.update(recorded, Array.append(line)), childProcessSpawner.spawn(command));
  });

  return {
    spawned: Ref.get(recorded),
    spawner: recording,
  };
});

/**
 * A spawner whose processes print nothing and exit with code 0 at once, wrapped to record each command it spawns as its
 * program and arguments joined with spaces: the spawner, and what it recorded so far. Nothing really runs, so a test
 * that only asks which commands a start spawned never waits for a process.
 */
export const recordingStandIn = Effect.gen(function* () {
  const recorded = yield* Ref.make<readonly string[]>([]);
  const standIn = printingSpawner('');

  const recording = ChildProcessSpawner.make((command) => {
    const line = Match.value(command).pipe(
      Match.tag('StandardCommand', (standard) => {
        return Array.join(Array.map([standard.command, ...standard.args], String), ' ');
      }),
      Match.orElse((other) => {
        return other._tag;
      }),
    );

    return Effect.andThen(Ref.update(recorded, Array.append(line)), standIn.spawn(command));
  });

  return {
    spawned: Ref.get(recorded),
    spawner: recording,
  };
});
