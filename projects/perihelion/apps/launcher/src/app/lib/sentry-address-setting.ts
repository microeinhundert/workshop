import { parseSentryDsn } from '@microeinhundert/sentry';
import { Array, Config, Effect, Function, Option, Record, Redacted, String, Tuple } from 'effect';

import { type BuiltVariables, settingOfLauncher } from '#src/app/lib/built-setting.ts';
import { SentryAddressInvalid } from '#src/app/lib/sentry-address-failures.ts';
import type { SentryAddresses } from '#src/features/reports/model/sentry-addresses.ts';

/**
 * The variable with the address the Launcher reports to.
 */
const LAUNCHER_VARIABLE = 'PERIHELION_LAUNCHER_SENTRY_DSN';

/**
 * The variable with the address the Stage reports to.
 */
const STAGE_VARIABLE = 'PERIHELION_STAGE_SENTRY_DSN';

/**
 * The address a variable holds, none where it is not set or empty, as a CI writes a variable that has no value. One
 * that names no project in Sentry fails.
 */
const sentryAddress = Effect.fnUntraced(function* (variable: string) {
  const text = yield* Config.withDefault(Config.String(variable), '');

  if (String.isEmpty(text)) {
    return Option.none();
  }

  const address = Redacted.make(text);

  yield* Effect.mapError(parseSentryDsn(address), ({ message }) => {
    return SentryAddressInvalid.make({
      message: `${variable} is not the address of a project in Sentry: ${message}`,
      variable,
    });
  });

  return Option.some(address);
});

/**
 * Reads the addresses from the environment of a build, to be written into it, without those that are not set. One that
 * cannot be read stops the build.
 */
export const sentryAddressesOfBuild: Effect.Effect<BuiltVariables, Config.ConfigError | SentryAddressInvalid> = Effect.forEach(
  [LAUNCHER_VARIABLE, STAGE_VARIABLE],
  (variable) => {
    return Effect.map(sentryAddress(variable), (address) => {
      return Option.map(address, (given) => {
        return Tuple.make(variable, Redacted.value(given));
      });
    });
  },
  {
    concurrency: 1,
  },
).pipe(Effect.map(Function.compose(Array.getSomes, Record.fromEntries)));

/**
 * Reads the addresses as the Launcher starts: what its build carries, each of which the environment may replace only in
 * a Launcher that is not packaged.
 */
export const sentryAddressesOfLauncher = Effect.fn('sentryAddressesOfLauncher')(function* (built: BuiltVariables, isPackaged: boolean) {
  const addresses: SentryAddresses = {
    launcher: yield* settingOfLauncher(sentryAddress(LAUNCHER_VARIABLE), built, isPackaged),
    stage: yield* settingOfLauncher(sentryAddress(STAGE_VARIABLE), built, isPackaged),
  };

  return addresses;
});
