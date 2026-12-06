import { DateTime, Effect, Option, Record, Schema } from 'effect';
import type { Plugin } from 'vite-plus';

/**
 * The expression the Worker reads the instant its clock starts at from: the instant as an ISO 8601 string under
 * `vp dev` with a start given, an empty string in every other run, so a build always keeps the real clock.
 */
const CLOCK_START = 'import.meta.env.STUDIO_CLOCK_START';

/**
 * The expression the Worker reads the real instant at which the dev server started from: an ISO 8601 string whenever
 * {@link CLOCK_START} is one, an empty string otherwise. The Worker's clock reads the start at that instant, so every
 * runtime the server builds, after each reload of the Worker included, reads one continuous clock.
 */
const SERVER_STARTED_AT = 'import.meta.env.STUDIO_SERVER_STARTED_AT';

/**
 * Options of {@link studioClockPlugin}: the instant the Worker's clock starts at under `vp dev`, none for the real clock.
 */
interface StudioClockOptions {
  readonly start: Option.Option<DateTime.Utc>;
}

/**
 * Encodes the defines' values as JSON literals, which are also valid JavaScript source.
 */
const encodeDefines = Schema.encodeEffect(
  Schema.Struct({
    serverStartedAt: Schema.fromJsonString(Schema.String),
    start: Schema.fromJsonString(Schema.String),
  }),
);

/**
 * The instants a run defines, as ISO 8601 strings: the start and the real instant of now, when the server starts, for
 * `vp dev` with a start given; empty strings otherwise.
 */
const clockInstantsOf = Effect.fnUntraced(function* (start: Option.Option<DateTime.Utc>, serving: boolean) {
  if (!serving || Option.isNone(start)) {
    return {
      serverStartedAt: '',
      start: '',
    };
  }

  const now = yield* DateTime.now;

  return {
    serverStartedAt: DateTime.formatIso(now),
    start: DateTime.formatIso(start.value),
  };
});

/**
 * The defines of a run, its instants ({@link clockInstantsOf}) as JSON literals.
 */
const clockDefines = Effect.fnUntraced(function* (start: Option.Option<DateTime.Utc>, serving: boolean) {
  const instants = yield* clockInstantsOf(start, serving);
  const { serverStartedAt, start: clockStart } = yield* encodeDefines(instants);

  return Record.fromEntries([
    [CLOCK_START, clockStart],
    [SERVER_STARTED_AT, serverStartedAt],
  ]);
});

/**
 * Sets the defines of the Worker's clock for every run, Vitest's included: the given start and the instant the server
 * started under `vp dev`, the real clock under `vp build` whatever the options say, so a deployed Worker never runs on
 * a shifted clock.
 */
export const studioClockPlugin = ({ start }: StudioClockOptions): Plugin => {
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
