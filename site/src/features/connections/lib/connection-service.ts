import { Context, Effect, Layer } from 'effect';

import { requireBflKey } from '@/features/connections/model/bfl-key-input';
import { ConnectionEvents, ConnectionEventSchema } from '@/features/connections/model/connection-events';
import { Credentials } from '@/features/connections/model/credential-vault';
import { KeyVerification } from '@/features/connections/model/key-verification';
import { domain } from '@/shared/lib/domain-effect';

/**
 * Builds the connection service from the credential vault, the provider's key check and the connection event bus.
 */
const make = Effect.gen(function* () {
  const events = yield* ConnectionEvents;
  const verification = yield* KeyVerification;

  /**
   * Validates a BFL key, verifies it with the provider and stores it encrypted, so only
   * working keys are ever saved.
   */
  const connect = Effect.fn('Connections.connect')(function* (key: string) {
    const validatedKey = yield* domain(() => {
      return requireBflKey(key);
    });

    yield* verification.verify(validatedKey);
    const credentials = yield* Credentials;
    yield* credentials.save(validatedKey);
    yield* events.publish(ConnectionEventSchema.cases.ConnectionChanged.make({ connected: true }));

    return { connected: true };
  });

  /**
   * Removes the saved BFL key so later generations require a new connection.
   */
  const disconnect = Effect.fn('Connections.disconnect')(function* () {
    const credentials = yield* Credentials;
    yield* credentials.remove;
    yield* events.publish(ConnectionEventSchema.cases.ConnectionChanged.make({ connected: false }));

    return { connected: false };
  });

  return { connect, disconnect };
});

/**
 * Application service for connecting and disconnecting the user's BFL account.
 */
export class ConnectionService extends Context.Service<ConnectionService, Effect.Success<typeof make>>()('flux-person-compose-studio/features/connections/lib/connection-service/ConnectionService') {
  static readonly layerNoDeps = Layer.effect(ConnectionService, make);
}
