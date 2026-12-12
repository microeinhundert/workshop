import { ConfigProvider, Effect } from 'effect';

/**
 * Runs an effect in an environment of the given variables only, so the variables of the lock are what the test sets.
 */
export const withEnvironment = (env: { readonly [Name in string]: string }) => {
  return Effect.provideService(
    ConfigProvider.ConfigProvider,
    ConfigProvider.fromEnv({
      env,
    }),
  );
};
