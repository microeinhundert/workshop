import { Array, Effect, Schema } from 'effect';
import { vi } from 'vite-plus/test';

/**
 * A console level the Worker's JSON logger writes to.
 */
type LogLevel = 'error' | 'info' | 'warn';

/**
 * The arguments of one console call of the JSON logger: a single line of text.
 */
const decodeLogCalls = Schema.decodeUnknownEffect(Schema.Array(Schema.Tuple([Schema.String])));

/**
 * Every line the Worker logged at a console level so far, oldest first; the level's console method is spied on.
 */
export const loggedLines = Effect.fn('loggedLines')(function* (level: LogLevel) {
  const calls = yield* decodeLogCalls(vi.spyOn(console, level).mock.calls);

  return Array.map(calls, ([line]) => {
    return line;
  });
});

/**
 * Every line the Worker logged at any level so far.
 */
export const everyLoggedLine = Effect.map(Effect.forEach(['error', 'info', 'warn'] as const, loggedLines, { concurrency: 1 }), Array.flatten);
