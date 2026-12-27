import { assert, describe, it } from '@effect/vitest';
import { ConfigProvider, Effect, Inspectable, Option, Redacted } from 'effect';

import type { BuiltVariables } from '#src/app/lib/built-setting.ts';
import { sentryAddressesOfBuild, sentryAddressesOfLauncher } from '#src/app/lib/sentry-address-setting.ts';

/**
 * The variables of a build whose Launcher and Stage both report.
 */
const VARIABLES = {
  PERIHELION_LAUNCHER_SENTRY_DSN: 'https://launcher@sentry.test/1',
  PERIHELION_STAGE_SENTRY_DSN: 'https://stage@sentry.test/2',
};

/**
 * Runs with these variables as the whole environment.
 */
const inEnvironment = (variables: BuiltVariables) => {
  return Effect.provideService(ConfigProvider.ConfigProvider, ConfigProvider.fromEnvRecord(variables));
};

/**
 * The addresses a Launcher reports to, as texts, with a developer's own address for the Launcher around it.
 */
const addressesOf = Effect.fnUntraced(
  function* (built: BuiltVariables, isPackaged: boolean) {
    const { launcher, stage } = yield* sentryAddressesOfLauncher(built, isPackaged);

    return {
      launcher: Option.getOrNull(Option.map(launcher, Redacted.value)),
      stage: Option.getOrNull(Option.map(stage, Redacted.value)),
    };
  },
  inEnvironment({
    PERIHELION_LAUNCHER_SENTRY_DSN: 'http://mine@127.0.0.1/3',
  }),
);

describe('the setting of where reports go', () => {
  it.effect('is written into a build', () => {
    return Effect.gen(function* () {
      const built = yield* sentryAddressesOfBuild;

      assert.deepStrictEqual(built, VARIABLES);
    }).pipe(inEnvironment(VARIABLES));
  });

  it.effect('leaves a build without the one that is empty, and has the other', () => {
    return Effect.gen(function* () {
      const built = yield* sentryAddressesOfBuild;

      assert.deepStrictEqual(built, {
        PERIHELION_STAGE_SENTRY_DSN: 'https://stage@sentry.test/2',
      });
    }).pipe(
      inEnvironment({
        ...VARIABLES,
        PERIHELION_LAUNCHER_SENTRY_DSN: '',
      }),
    );
  });

  it.effect.each([{ address: 'no address' }, { address: 'https://sentry.test/1' }, { address: 'https://launcher@sentry.test/' }, { address: 'file://launcher@sentry.test/1' }])('stops a build with "$address", which it does not repeat', ({ address }) => {
    return Effect.gen(function* () {
      const failure = yield* Effect.flip(sentryAddressesOfBuild);

      assert.strictEqual(failure._tag, 'SentryAddressInvalid');
      assert.include(failure.message, 'PERIHELION_LAUNCHER_SENTRY_DSN');
      assert.notInclude(Inspectable.toStringUnknown(failure), address);
    }).pipe(
      inEnvironment({
        PERIHELION_LAUNCHER_SENTRY_DSN: address,
      }),
    );
  });

  it.effect('comes from the environment, each address by itself, in a Launcher that is not packaged', () => {
    return Effect.gen(function* () {
      const addresses = yield* addressesOf(VARIABLES, false);

      assert.deepStrictEqual(addresses, {
        launcher: 'http://mine@127.0.0.1/3',
        stage: 'https://stage@sentry.test/2',
      });
    });
  });

  it.effect('comes from the build alone in a packaged one', () => {
    return Effect.gen(function* () {
      const addresses = yield* addressesOf({}, true);

      assert.deepStrictEqual(addresses, {
        launcher: null,
        stage: null,
      });
    });
  });
});
