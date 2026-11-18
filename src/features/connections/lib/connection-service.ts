import { Context, Effect, Layer } from 'effect';

import { requireBflKey } from '@/features/connections/lib/guards';
import { domain } from '@/shared/lib/effects';
import { Credentials, Generator } from '@/shared/model/ports';

const make = Effect.gen(function* () {
  const credentials = yield* Credentials;
  const generator = yield* Generator;

  const connect = Effect.fn('Connections.connect')(function* (key: string) {
    const validatedKey = yield* domain(() => {
      return requireBflKey(key);
    });
    yield* generator.verify(validatedKey);
    yield* credentials.save(validatedKey);
    return { connected: true };
  });

  const disconnect = Effect.fn('Connections.disconnect')(function* () {
    yield* credentials.remove();
    return { connected: false };
  });

  return { connect, disconnect };
});

export class ConnectionService extends Context.Service<ConnectionService, Effect.Success<typeof make>>()('Studio/Connections') {
  static readonly layer = Layer.effect(ConnectionService, make);
}
