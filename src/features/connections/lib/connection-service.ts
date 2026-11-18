import { Context, Effect, Layer } from 'effect';

import { requireBflKey } from '@/features/connections/lib/guards';
import { domain } from '@/shared/lib/effects';
import { DomainEvents, DomainEventSchema } from '@/shared/model/domain-events';
import { Credentials, Generator } from '@/shared/model/ports';

/**
 * Builds the connection service from the credential vault, the BFL generator port and the event bus.
 */
const make = Effect.gen(function* () {
  const events = yield* DomainEvents;
  const generator = yield* Generator;

  /**
   * Validates a BFL key, verifies it with the provider and stores it encrypted, so only
   * working keys are ever saved.
   */
  const connect = Effect.fn('Connections.connect')(function* (key: string) {
    const validatedKey = yield* domain(() => {
      return requireBflKey(key);
    });

    yield* generator.verify(validatedKey);
    const credentials = yield* Credentials;
    yield* credentials.save(validatedKey);
    yield* events.publish(DomainEventSchema.cases.ConnectionChanged.make({ connected: true }));

    return { connected: true };
  });

  /**
   * Removes the saved BFL key so later generations require a new connection.
   */
  const disconnect = Effect.fn('Connections.disconnect')(function* () {
    const credentials = yield* Credentials;
    yield* credentials.remove;
    yield* events.publish(DomainEventSchema.cases.ConnectionChanged.make({ connected: false }));

    return { connected: false };
  });

  return { connect, disconnect };
});

/**
 * Application service for connecting and disconnecting the user's BFL account.
 */
export class ConnectionService extends Context.Service<ConnectionService, Effect.Success<typeof make>>()('flux-person-compose-studio/features/connections/lib/connection-service/ConnectionService') {
  static readonly layer = Layer.effect(ConnectionService, make);
}
