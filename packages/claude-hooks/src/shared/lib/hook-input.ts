import { Effect, Stdio, Stream } from 'effect';

/**
 * The hook's standard input as one text.
 */
export const hookInput = Effect.gen(function* () {
  const stdio = yield* Stdio.Stdio;

  return yield* stdio.stdin.pipe(Stream.decodeText, Stream.mkString);
});
