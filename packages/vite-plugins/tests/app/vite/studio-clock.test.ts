import { assert, describe, it } from '@effect/vitest';
import { DateTime, Effect, Option } from 'effect';
import { resolveConfig } from 'vite-plus';

import { studioClock } from '#src/app/vite/studio-clock.ts';

/**
 * The define the Worker reads the instant its clock starts at from.
 */
const CLOCK_START = 'import.meta.env.STUDIO_CLOCK_START';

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
          studioClock({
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

  it.effect('defines no start under build, even when one is given', () => {
    return Effect.gen(function* () {
      const define = yield* resolvedDefines(START, 'build');

      assert.strictEqual(define?.[CLOCK_START], '""');
    });
  });

  it.effect('defines no start under serve when none is given', () => {
    return Effect.gen(function* () {
      const define = yield* resolvedDefines(Option.none(), 'serve');

      assert.strictEqual(define?.[CLOCK_START], '""');
    });
  });
});
