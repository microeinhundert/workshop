import { DateTime, Effect, Function, Option, Record, Schema } from 'effect';
import type { Plugin } from 'vite-plus';

/**
 * The expression the Worker reads the instant its clock starts at from: the instant as an ISO 8601 string under
 * `vp dev` with a start given, an empty string in every other run, so a build always keeps the real clock.
 */
const CLOCK_START = 'import.meta.env.STUDIO_CLOCK_START';

/**
 * Options of {@link studioClock}: the instant the Worker's clock starts at under `vp dev`, none for the real clock.
 */
interface StudioClockOptions {
  readonly start: Option.Option<DateTime.Utc>;
}

/**
 * Encodes the define's value as a JSON literal, which is also valid JavaScript source.
 */
const encodeDefine = Schema.encodeEffect(Schema.fromJsonString(Schema.String));

/**
 * The clock start a run defines: the start's ISO 8601 string when the run is `vp dev`, an empty string otherwise.
 */
const clockStartOf = (start: Option.Option<DateTime.Utc>, serving: boolean) => {
  if (!serving) {
    return '';
  }

  return Option.getOrElse(Option.map(start, DateTime.formatIso), Function.constant(''));
};

/**
 * The define of a run, its clock start ({@link clockStartOf}) as a JSON literal.
 */
const clockDefines = Effect.fnUntraced(function* (start: Option.Option<DateTime.Utc>, serving: boolean) {
  const value = yield* encodeDefine(clockStartOf(start, serving));

  return Record.fromEntries([[CLOCK_START, value]]);
});

/**
 * Sets the define of the Worker's clock start for every run, Vitest's included: the given start under `vp dev`, the
 * real clock under `vp build` whatever the options say, so a deployed Worker never runs on a shifted clock.
 */
export const studioClock = ({ start }: StudioClockOptions): Plugin => {
  return {
    config: (_config, { command }) => {
      return clockDefines(start, command === 'serve').pipe(
        Effect.map((define) => {
          return {
            define,
          };
        }),
        Effect.runPromise,
      );
    },
    name: 'studio-clock',
  };
};
