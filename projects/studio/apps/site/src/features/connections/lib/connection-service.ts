import { Context, Effect, Layer } from 'effect';

import { requireBflKey } from '#src/features/connections/model/bfl-key-input.ts';
import { ConnectionEvents, ConnectionEventSchema } from '#src/features/connections/model/connection-events.ts';
import type { ConnectionRequestSchema } from '#src/features/connections/model/connection-request.ts';
import { Credentials } from '#src/features/connections/model/credential-vault.ts';
import { KeyVerification } from '#src/features/connections/model/key-verification.ts';
import { domain } from '#src/shared/lib/domain-effect.ts';

/**
 * Announces the user's new connection state on the connection event bus and returns it.
 */
const announceConnection = Effect.fnUntraced(function* (events: (typeof ConnectionEvents)['Service'], connected: boolean) {
  yield* events.publish(
    ConnectionEventSchema.cases.ConnectionChanged.make({
      connected,
    }),
  );

  return {
    connected,
  };
});

/**
 * The connection state of a user without a saved key.
 */
const DISCONNECTED = {
  connected: false,
};

/**
 * Builds the connection service from the credential vault, the provider's key check and the connection event bus.
 */
const make = Effect.gen(function* () {
  const connectionEvents = yield* ConnectionEvents;
  const keyVerification = yield* KeyVerification;

  /**
   * Validates the BFL key of a connection request, verifies it with the provider and stores it encrypted, so only
   * working keys are ever saved.
   */
  const connect = Effect.fn('Connections.connect')(function* (request: typeof ConnectionRequestSchema.Type) {
    const validatedKey = yield* domain(() => {
      return requireBflKey(request.key);
    });

    yield* keyVerification.verify(validatedKey);

    // The save is the write: a disconnect after the key was verified never leaves it unsaved.
    return yield* Effect.uninterruptible(
      Effect.gen(function* () {
        const credentials = yield* Credentials;
        yield* credentials.save(validatedKey);

        return yield* announceConnection(connectionEvents, true);
      }),
    );
  });

  /**
   * Removes the saved BFL key so later generations require a new connection. The change is announced only when a key
   * was removed: a disconnect that found none changed nothing.
   */
  const disconnect = Effect.fn('Connections.disconnect')(function* () {
    const credentials = yield* Credentials;
    const isRemoved = yield* credentials.remove;

    if (!isRemoved) {
      return DISCONNECTED;
    }

    return yield* announceConnection(connectionEvents, false);
  });

  return {
    connect,
    disconnect,
  };
});

/**
 * Application service for connecting and disconnecting the user's BFL account.
 */
export class ConnectionService extends Context.Service<ConnectionService>()('@microeinhundert/studio-site/features/connections/lib/connection-service/ConnectionService', {
  make,
}) {
  static readonly layerNoDeps = Layer.effect(this, this.make);
}
