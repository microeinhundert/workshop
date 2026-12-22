import { Data, Effect, Function, Sink, Stream } from 'effect';
import { ChildProcessSpawner } from 'effect/process';

/**
 * A spawner that starts nothing: every command has ended with the exit code 0 and printed the given text, as a wrapper
 * named `git` might. The test kit has such a spawner, but depends on this package.
 */
export const printingSpawner = (text: string) => {
  const printed = Stream.make(new TextEncoder().encode(text));
  const ended = ChildProcessSpawner.ExitCode(0);

  return ChildProcessSpawner.make(
    Function.constant(
      Effect.sync(() => {
        return ChildProcessSpawner.makeHandle({
          all: printed,
          exitCode: Effect.succeed(ended),
          exitStatus: Effect.succeed(
            Data.taggedEnum<ChildProcessSpawner.ExitStatus>().Exited({
              code: ended,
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
      }),
    ),
  );
};
