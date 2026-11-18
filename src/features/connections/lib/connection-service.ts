import { Context, Effect, Layer } from 'effect';

import { requireBflKey } from '@/features/connections/lib/guards';
import { domain } from '@/shared/lib/effects';
import { Generator, Credentials } from '@/shared/model/ports';
const make = Effect.gen(function* () {
  const generator = yield* Generator,
    credentials = yield* Credentials;
  return {
    connect: Effect.fn('Connections.connect')(function* (key: string) {
      const validated = yield* domain(() => requireBflKey(key));
      yield* generator.verify(validated);
      yield* credentials.save(validated);
      return { connected: true };
    }),
    disconnect: Effect.fn('Connections.disconnect')(function* () {
      yield* credentials.remove();
      return { connected: false };
    }),
  };
});
export class ConnectionService extends Context.Service<ConnectionService, Effect.Success<typeof make>>()('Studio/Connections') {
  static readonly layer = Layer.effect(ConnectionService, make);
}
