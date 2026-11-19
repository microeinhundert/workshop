import { Effect } from 'effect';

import { requireBflConnection } from '@/features/connections/lib/bfl-connection-guard';
import { domain } from '@/shared/lib/domain-effect';
import { Credentials } from '@/shared/model/credential-vault';

/**
 * Reads the saved BFL key, failing with the given message when none is connected.
 */
export const requireBflKey = Effect.fn('Generations.requireBflKey')(function* (message: string) {
  const credentials = yield* Credentials;
  const storedKey = yield* credentials.get;

  return yield* domain(() => {
    return requireBflConnection(storedKey, message);
  });
});
