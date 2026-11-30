import { NodeServices } from '@effect/platform-node';
import { ConfigProvider, Effect, Layer } from 'effect';
import { Digest } from 'effect/crypto';

import { SessionState } from '#src/features/session/api/session-state.ts';

/**
 * The session state on Node's file system, with the services it runs on beside it, for a suite's `layer`.
 */
export const SESSION_STATE_LAYER = SessionState.layerNoDeps.pipe(Layer.provideMerge(Layer.merge(NodeServices.layer, Digest.layerWebCrypto)));

/**
 * Runs an effect in an environment of the given variables only, so `CLAUDE_PROJECT_DIR` and `TMPDIR` are what the test
 * sets.
 */
export const withEnvironment = (env: { readonly [Name in string]: string }) => {
  return Effect.provideService(
    ConfigProvider.ConfigProvider,
    ConfigProvider.fromEnv({
      env,
    }),
  );
};
