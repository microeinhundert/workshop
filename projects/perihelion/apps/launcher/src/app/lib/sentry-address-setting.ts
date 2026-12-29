import { parseSentryDsn } from '@microeinhundert/sentry';
import { Config, Effect, Function, Option, Redacted, String } from 'effect';

import { type BuiltVariables, settingOfLauncher } from '#src/app/lib/built-setting.ts';
import { SentryAddressInvalid } from '#src/app/lib/sentry-address-failures.ts';

/**
 * The variable with the address the Launcher and the Stage report to.
 */
const VARIABLE = 'PERIHELION_SENTRY_DSN';

/**
 * The address the variable holds, none where it is not set or empty, as a CI
 * writes a variable that has no value. One that names no project in Sentry fails.
 */
const sentryAddress = Effect.gen(function* () {
  const address = yield* Config.withDefault(Config.Redacted(VARIABLE), Redacted.make(''));

  if (String.isEmpty(Redacted.value(address))) {
    return Option.none();
  }

  yield* Effect.mapError(parseSentryDsn(address), ({ message }) => {
    return SentryAddressInvalid.make({
      message: `${VARIABLE} is not the address of a project in Sentry: ${message}`,
    });
  });

  return Option.some(address);
});

/**
 * Reads the address from the environment of a build, to be written into it,
 * nothing where it is not set. One that cannot be read stops the build.
 */
export const sentryAddressOfBuild: Effect.Effect<BuiltVariables, Config.ConfigError | SentryAddressInvalid> = Effect.map(
  sentryAddress,
  Option.match({
    onNone: Function.constant({}),
    onSome: (address) => {
      return {
        [VARIABLE]: Redacted.value(address),
      };
    },
  }),
);

/**
 * Reads the address as the Launcher starts: what its build carries, which
 * the environment may replace only in a Launcher that is not packaged.
 */
export const sentryAddressOfLauncher = (built: BuiltVariables, isPackaged: boolean) => {
  return settingOfLauncher(sentryAddress, built, isPackaged);
};
