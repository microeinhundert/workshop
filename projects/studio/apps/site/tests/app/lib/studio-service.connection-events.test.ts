import { assert, layer } from '@effect/vitest';
import { Effect, PubSub, Ref } from 'effect';

import { StudioService } from '#src/app/lib/studio-service.ts';
import { ConnectionEvents } from '#src/features/connections/model/connection-events.ts';
import { Credentials } from '#src/features/connections/model/credential-vault.ts';
import { ApplicationFixture, applicationLayer } from '#tests/helpers/application-fixture.ts';

layer(applicationLayer, {
  buildPerTest: true,
})('Connection events of the use cases', (it) => {
  it.effect('announces a disconnect only when it removed a saved key', () => {
    return Effect.gen(function* () {
      const { ports } = yield* ApplicationFixture;
      const connectionEvents = yield* ConnectionEvents;
      const subscription = yield* connectionEvents.subscribe;
      const studio = yield* StudioService;
      const isSaved = yield* Ref.make(true);

      const vault = Credentials.of({
        ...ports.credentials,
        remove: Ref.getAndSet(isSaved, false),
      });

      const first = yield* Effect.provideService(studio.disconnect(), Credentials, vault);
      const second = yield* Effect.provideService(studio.disconnect(), Credentials, vault);
      const events = yield* PubSub.takeUpTo(subscription, 10);

      assert.deepStrictEqual(
        [first, second],
        [
          {
            connected: false,
          },
          {
            connected: false,
          },
        ],
      );

      assert.lengthOf(events, 1);
    });
  });
});
