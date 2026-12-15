import { assert, describe, it } from '@effect/vitest';
import { DateTime, Effect, Option, Schema } from 'effect';
import { resolveConfig } from 'vite-plus';

import { studioClockPlugin } from '#src/app/vite/studio-clock-plugin.ts';

/**
 * The define the Worker reads the instant its clock starts at from.
 */
const CLOCK_START = 'import.meta.env.STUDIO_CLOCK_START';

/**
 * The define the Worker reads the real instant at which the dev server started from.
 */
const SERVER_STARTED_AT = 'import.meta.env.STUDIO_SERVER_STARTED_AT';

/**
 * Decodes the JSON literal of a define to the instant it carries.
 */
const decodeInstant = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.DateTimeUtcFromString));

/**
 * An instant to start the clock at.
 */
const START = DateTime.make('2026-11-28T12:00:00.000Z');

/**
 * Resolves the config of a project with the clock plugin under a Vite command and returns its defines.
 */
const resolvedDefines = (start: Option.Option<DateTime.Utc>, command: 'build' | 'serve') => {
  return Effect.promise(() => {
    return resolveConfig(
      {
        configFile: false,
        logLevel: 'silent',
        plugins: [
          studioClockPlugin({
            start,
          }),
        ],
      },
      command,
    );
  }).pipe(
    Effect.map((config) => {
      return config.define;
    }),
  );
};

describe('Studio clock plugin', () => {
  it.effect('defines the start as an ISO 8601 string under serve', () => {
    return Effect.gen(function* () {
      const define = yield* resolvedDefines(START, 'serve');

      assert.strictEqual(define?.[CLOCK_START], '"2026-11-28T12:00:00.000Z"');
    });
  });

  it.live('defines the real instant at which the server started under serve', () => {
    return Effect.gen(function* () {
      const before = yield* DateTime.now;
      const define = yield* resolvedDefines(START, 'serve');
      const after = yield* DateTime.now;
      const serverStartedAt = yield* decodeInstant(define?.[SERVER_STARTED_AT]);

      assert.isTrue(
        DateTime.between(serverStartedAt, {
          maximum: after,
          minimum: before,
        }),
      );
    });
  });

  it.effect('defines no start and no server start under build, even when a start is given', () => {
    return Effect.gen(function* () {
      const define = yield* resolvedDefines(START, 'build');

      assert.strictEqual(define?.[CLOCK_START], '""');
      assert.strictEqual(define?.[SERVER_STARTED_AT], '""');
    });
  });

  it.effect('defines no start and no server start under serve when no start is given', () => {
    return Effect.gen(function* () {
      const define = yield* resolvedDefines(Option.none(), 'serve');

      assert.strictEqual(define?.[CLOCK_START], '""');
      assert.strictEqual(define?.[SERVER_STARTED_AT], '""');
    });
  });
});
