import { Effect, Sink, Stdio, Stream } from 'effect';

/**
 * The standard I/O of a hook process whose standard input carries the given text, as Claude Code writes a payload, and
 * whose output goes nowhere. Provide it with `Effect.provideService(Stdio.Stdio, hookStdio(payload))`.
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
