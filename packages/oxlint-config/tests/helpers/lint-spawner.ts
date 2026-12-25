import { Array, Data, Effect, Function, Number, Option, PlatformError, Predicate, Ref, Sink, Stdio, Stream, String } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

/**
 * The standard I/O of a lint whose standard output is a terminal or not, as given, and appends what is written to it
 * to the given text.
 */
export const capturingStdio = (printed: Ref.Ref<string>, terminal: boolean) => {
  return Stdio.make({
    args: Effect.succeed([]),
    stderr: Function.constant(Sink.drain),
    stdin: Stream.empty,
    stdout: () => {
      return Sink.forEach((chunk: string | Uint8Array) => {
        return Ref.update(printed, String.concat(Predicate.isString(chunk) ? chunk : new TextDecoder().decode(chunk)));
      });
    },
    stdoutIsTerminal: Effect.succeed(terminal),
  });
};

/**
 * The handle of a finished process that printed the given output and ended with the given exit code.
 */
export const finishedHandle = (exitCode: number, output: string) => {
  const printed = Stream.make(new TextEncoder().encode(output));

  return ChildProcessSpawner.makeHandle({
    all: printed,
    exitCode: Effect.succeed(ChildProcessSpawner.ExitCode(exitCode)),
    exitStatus: Effect.succeed(
      Data.taggedEnum<ChildProcessSpawner.ExitStatus>().Exited({
        code: ChildProcessSpawner.ExitCode(exitCode),
      }),
    ),
    getInputFd: Function.constant(Sink.drain),
    getOutputFd: Function.constant(Stream.empty),
    isRunning: Effect.succeed(false),
    kill: Function.constant(Effect.void),
    pid: ChildProcessSpawner.ProcessId(1),
    stderr: Stream.empty,
    stdin: Sink.drain,
    stdout: printed,
    unref: Effect.succeed(Effect.void),
  });
};

/**
 * What a lint that found problems prints before it ends with the exit code 1.
 */
interface FailedLint {
  readonly problems: string;
}

/**
 * The handle of a process that printed the given output: one that ended with 0, or a lint that found problems.
 */
const handleOf = (output: FailedLint | string) => {
  if (Predicate.isString(output)) {
    return finishedHandle(0, output);
  }

  return finishedHandle(1, output.problems);
};

/**
 * A spawner that starts a process printing each of the given outputs in turn and fails to start any after them, as a
 * lint does that cannot be spawned after the fixes were written.
 */
export const spawnerFailingAfter = (turns: Ref.Ref<number>, outputs: readonly (FailedLint | string)[]) => {
  return ChildProcessSpawner.make(() => {
    return Effect.flatMap(Ref.getAndUpdate(turns, Number.increment), (turn) => {
      return Option.match(Array.get(outputs, turn), {
        onNone: () => {
          return Effect.fail(
            PlatformError.systemError({
              _tag: 'NotFound',
              method: 'spawn',
              module: 'ChildProcess',
              pathOrDescriptor: 'effect-tsgo',
            }),
          );
        },
        onSome: (output) => {
          return Effect.succeed(handleOf(output));
        },
      });
    });
  });
};
