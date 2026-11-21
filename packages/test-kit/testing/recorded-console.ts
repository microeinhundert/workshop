import { Array, type Console, Effect, MutableRef } from 'effect';
import { TestConsole } from 'effect/testing';

/**
 * Every console level the Worker logs at, in the order a test reads them.
 */
const LOG_LEVELS: readonly LogLevel[] = ['error', 'info', 'warn'];

/**
 * A console level the Worker's JSON logger writes to.
 */
export type LogLevel = 'error' | 'info' | 'warn';

/**
 * One console call of the JSON logger: its level and the text it wrote.
 */
interface ConsoleCall {
  readonly level: LogLevel;
  readonly line: string;
}

/**
 * The console calls recorded so far, oldest first.
 */
type RecordedCalls = MutableRef.MutableRef<readonly ConsoleCall[]>;

/**
 * Creates the console method of one level, which records each call as a line of that level.
 */
const recorder = (calls: RecordedCalls, level: LogLevel) => {
  return (...parameters: readonly string[]) => {
    MutableRef.update(calls, (recorded) => {
      return Array.append(recorded, {
        level,
        line: Array.join(parameters, ' '),
      });
    });
  };
};

/**
 * Creates the reader of every line the Worker logged at a console level so far, oldest first.
 */
const lineReader = (calls: RecordedCalls) => {
  return (level: LogLevel) => {
    return Effect.sync(() => {
      return Array.flatMap(MutableRef.get(calls), (call) => {
        if (call.level !== level) {
          return [];
        }

        return [call.line];
      });
    });
  };
};

/**
 * A console for the Worker that records the lines of its JSON logger by level instead of printing them; the other
 * console methods come from Effect's `TestConsole`.
 */
export const recordedConsole = Effect.gen(function* () {
  const testConsole = yield* TestConsole.make;
  const calls = MutableRef.make<readonly ConsoleCall[]>([]);

  /**
   * The console the Worker logs to.
   */
  const console: Console.Console = {
    ...testConsole,
    error: recorder(calls, 'error'),
    info: recorder(calls, 'info'),
    warn: recorder(calls, 'warn'),
  };

  /**
   * Every line the Worker logged at a console level so far, oldest first.
   */
  const loggedLines = lineReader(calls);

  return {
    console,
    everyLoggedLine: Effect.map(
      Effect.forEach(LOG_LEVELS, loggedLines, {
        concurrency: 1,
      }),
      Array.flatten,
    ),
    loggedLines,
  };
});
