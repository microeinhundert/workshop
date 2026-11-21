import { domain } from '@studio/shared/lib/domain-effect.ts';
import { Effect } from 'effect';

import { requireBflConnection } from '#src/features/connections/model/bfl-connection-guard.ts';
import { Credentials } from '#src/features/connections/model/credential-vault.ts';

/**
 * Reads the saved BFL key, failing with the given message when none is connected.
 */
export const requireSavedBflKey = Effect.fn('Connections.requireSavedBflKey')(function* (message: string) {
  const credentials = yield* Credentials;
  const storedKey = yield* credentials.get;

  return yield* domain(() => {
    return requireBflConnection(storedKey, message);
  });
});
