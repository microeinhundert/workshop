import { Effect, Sink, Stdio, Stream } from 'effect';

/**
 * The standard I/O of a hook process whose standard input carries the given text, as Claude Code writes a payload, and
 * whose standard output and standard error streams go nowhere. Provide it with
 * `Effect.provideService(Stdio.Stdio, hookStdio(payload))`. It is not all a hook writes: the command line's help, its
 * failure messages and the logs go through the `Console` service, which a test reads with `TestConsole`.
 */
export const hookStdio = (input: string) => {
  return Stdio.make({
    args: Effect.succeed([]),
    stderr: () => {
      return Sink.drain;
    },
    stdin: Stream.encodeText(Stream.make(input)),
    stdout: () => {
      return Sink.drain;
    },
  });
};
