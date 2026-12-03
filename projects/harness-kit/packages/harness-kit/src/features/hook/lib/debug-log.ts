import { Array, Clock, Effect, Function, Logger, LogLevel, MutableRef, Option, Random, References, Schema } from 'effect';

import type { HookInput } from '#src/features/hook/model/claude-code/hook-input-codec.ts';
import { SessionState } from '#src/features/session/api/session-state.ts';
import { sessionVariable } from '#src/shared/lib/session-variable.ts';

/**
 * The environment variable that turns the debug log on when it is true, such as `1`.
 */
const DEBUG_VARIABLE = 'HARNESS_KIT_DEBUG';

/**
 * The values that turn the debug log on, those `Config.Boolean` reads as true. A hand copy of effect's
 * `Schema.TrueLiterals`: checked against effect 4.1.6, `node_modules/effect/dist/Schema.js` and `src/Schema.ts` export
 * it, but `dist/Schema.d.ts` does not declare it, so it cannot be imported with types. Replace the copy once a
 * version declares it.
 */
const TRUE_VALUES = Schema.Literals(['1', 'on', 'true', 'y', 'yes']);

/**
 * Whether the debug log is on: `HARNESS_KIT_DEBUG` set to a true value (`1`, `true`, `yes`, `on`, `y`) in the hook's
 * environment; off when it is unset or any other value, so a hook never fails over its debug switch.
 */
const debugEnabled = Effect.map(sessionVariable(DEBUG_VARIABLE), Option.exists(Schema.is(TRUE_VALUES)));

/**
 * Effect's default logger without debug lines, which only the debug log takes: the command line logs through it, so
 * a debug log stays off standard error, which the agent reads.
 */
export const CONSOLE_LOGGER = Logger.make((options: Logger.Options<unknown>) => {
  if (LogLevel.isGreaterThan(options.logLevel, 'Debug')) {
    Logger.defaultLogger.log(options);
  }
});

/**
 * The name of one hook call's debug log in its session's state: when it ran, its event and a random part, so two
 * calls at once each keep their own.
 */
const debugEntryName = Effect.fn('debugEntryName')(function* (input: HookInput) {
  const millis = yield* Clock.currentTimeMillis;
  const suffix = yield* Random.nextIntBetween(0, 1_000_000);

  return `debug/${millis}-${input._tag}-${suffix}.log`;
});

/**
 * Runs the write of a debug log with any failure or defect dropped: the debug log is a diagnosis, never part of the
 * answer. An interruption still interrupts.
 */
const dropFailures = <Failure>(write: Effect.Effect<void, Failure>) => {
  return write.pipe(Effect.ignore, Effect.catchDefect(Function.constant(Effect.void)));
};

/**
 * Runs the effect with every log line, debug lines included, collected in logfmt and written as one entry of the
 * call's session state once it ends; a debug log that cannot be written, even one whose write dies, is dropped, so it
 * never changes the answer.
 */
const debugLogged = Effect.fn('debugLogged')(function* <Value, Failure, Requirements>(input: HookInput, effect: Effect.Effect<Value, Failure, Requirements>) {
  const sessionState = yield* SessionState;
  const lines = MutableRef.make<readonly string[]>([]);

  const collector = Logger.make((options: Logger.Options<unknown>) => {
    MutableRef.update(lines, Array.append(Logger.formatLogFmt.log(options)));
  });

  const write = Effect.flatMap(debugEntryName(input), (name) => {
    return sessionState.write(input, name, Array.join(MutableRef.get(lines), '\n'));
  });

  return yield* Effect.withLogger(effect, collector).pipe(Effect.provideService(References.MinimumLogLevel, 'Debug'), Effect.ensuring(dropFailures(write)));
});

/**
 * Runs the dispatch of a hook call with a debug log under `HARNESS_KIT_DEBUG=1`: every log line of the call, each
 * Policy's Decision and timing among them, goes through Effect's `Logger` into `debug/<time>-<event>-<n>.log` of the
 * session's state; without it, the effect runs as it is.
 */
export const withDebugLog = (input: HookInput) => {
  return <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
    return Effect.flatMap(debugEnabled, (enabled) => {
      if (enabled) {
        return debugLogged(input, effect);
      }

      return effect;
    });
  };
};
