import { Duration, Effect, Stdio, Stream } from 'effect';

/**
 * How long the hook waits for Claude Code to write its payload and close standard input. Claude Code writes the payload
 * at once; a standard input that never closes would otherwise hold the hook until Claude Code kills it at its
 * configured `timeout`, which lets the tool call through.
 */
export const HOOK_INPUT_DEADLINE = Duration.seconds(5);

/**
 * The hook's standard input as one text; fails with `TimeoutError` when it is still open after
 * {@link HOOK_INPUT_DEADLINE}.
 */
export const hookInput = Effect.gen(function* () {
  const stdio = yield* Stdio.Stdio;

  return yield* stdio.stdin.pipe(Stream.decodeText, Stream.mkString);
}).pipe(Effect.timeout(HOOK_INPUT_DEADLINE));
