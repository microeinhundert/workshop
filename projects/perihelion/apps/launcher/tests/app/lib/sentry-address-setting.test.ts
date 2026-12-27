import { assert, describe, it } from '@effect/vitest';
import { ConfigProvider, Effect, Inspectable, Option, Redacted } from 'effect';

import type { BuiltVariables } from '#src/app/lib/built-setting.ts';
import { sentryAddressOfBuild, sentryAddressOfLauncher } from '#src/app/lib/sentry-address-setting.ts';

/**
 * The variables of a build that reports.
 */
const VARIABLES = {
  PERIHELION_SENTRY_DSN: 'https://perihelion@sentry.test/1',
};

/**
 * Runs with these variables as the whole environment.
 */
const inEnvironment = (variables: BuiltVariables) => {
  return Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromEnvRecord(variables));
};

/**
 * The address a Launcher reports to, as a text, null where it has none.
 */
const addressOf = (built: BuiltVariables, isPackaged: boolean) => {
  return Effect.map(sentryAddressOfLauncher(built, isPackaged), (address) => {
    return Option.getOrNull(Option.map(address, Redacted.value));
  });
};

describe('the setting of where reports go', () => {
  it.effect('is written into a build', () => {
    return Effect.gen(function* () {
      const built = yield* sentryAddressOfBuild;

      assert.deepStrictEqual(built, VARIABLES);
    }).pipe(inEnvironment(VARIABLES));
  });

  it.effect('leaves a build without it where it is empty', () => {
    return Effect.gen(function* () {
      const built = yield* sentryAddressOfBuild;

      assert.deepStrictEqual(built, {});
    }).pipe(
      inEnvironment({
        PERIHELION_SENTRY_DSN: '',
      }),
    );
  });

  it.effect.each([{ address: 'no address' }, { address: 'https://sentry.test/1' }, { address: 'https://perihelion@sentry.test/' }, { address: 'file://perihelion@sentry.test/1' }])('stops a build with "$address", which it does not repeat', ({ address }) => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(sentryAddressOfBuild);

      assert.strictEqual(failure._tag, 'SentryAddressInvalid');
      assert.include(failure.message, 'PERIHELION_SENTRY_DSN');
      assert.notInclude(Inspectable.toStringUnknown(failure), address);
    }).pipe(
      inEnvironment({
        PERIHELION_SENTRY_DSN: address,
      }),
    );
  });

  it.effect('comes from the environment in a Launcher that is not packaged, and else from the build', () => {
    return Effect.gen(function* () {
      const given = yield* addressOf(VARIABLES, false).pipe(
        inEnvironment({
          PERIHELION_SENTRY_DSN: 'http://mine@127.0.0.1/3',
        }),
      );

      const carried = yield* addressOf(VARIABLES, false).pipe(inEnvironment({}));

      assert.strictEqual(given, 'http://mine@127.0.0.1/3');
      assert.strictEqual(carried, 'https://perihelion@sentry.test/1');
    });
  });

  it.effect('comes from the build alone in a packaged one', () => {
    return Effect.gen(function* () {
      const address = yield* addressOf({}, true);

      assert.isNull(address);
    }).pipe(inEnvironment(VARIABLES));
  });
});
