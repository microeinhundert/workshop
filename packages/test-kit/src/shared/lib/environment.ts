import { ConfigProvider, Effect } from 'effect';

/**
 * Runs an effect in an environment of the given variables only, so every `Config` read sees what the test sets and
 * nothing of the shell the suite runs in; no process state is set or restored.
 */
export const withEnvironment = (env: { readonly [Name in string]: string }) => {
  return Effect.provideService(
    ConfigProvider.ConfigProvider,
    ConfigProvider.fromEnv({
      env,
    }),
  );
};
