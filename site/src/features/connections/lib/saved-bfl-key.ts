import { Effect } from 'effect';

import { requireBflConnection } from '@/features/connections/model/bfl-connection-guard';
import { Credentials } from '@/features/connections/model/credential-vault';
import { domain } from '@/shared/lib/domain-effect';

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
