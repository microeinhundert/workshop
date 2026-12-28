import { NodeHttpClient, NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Deferred, Effect, Fiber, Layer, pipe, Stream } from 'effect';

import { VoiceFailed } from '#src/features/announcement/model/announcement-failures.ts';
import { Announcements } from '#src/features/announcement/model/announcements.ts';
import { announced, announcing, artist, heardStates, heldVoice, launcherFolder, TAKEN } from '#tests/helpers/announcement-runs.ts';

layer(Layer.merge(NodeServices.layer, NodeHttpClient.layerUndici), {
  buildPerTest: true,
})('how the voice is', (it) => {
  it.effect('is told as a Show begins, and once the Stage can get its announcement', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;
      const { goOn, speak, started } = yield* heldVoice;

      const { value } = yield* announcing(
        folder,
        Effect.gen(function* () {
          const states = yield* heardStates(3);

          yield* announced(artist('Daft Punk'));
          yield* Deferred.await(started);
          yield* Effect.yieldNow;
          yield* Deferred.succeed(goOn, undefined);

          return yield* Fiber.join(states);
        }),
        speak,
      );

      assert.deepStrictEqual(value, ['ready', 'preparing', 'ready']);
    });
  });

  it.effect('waits for an announcement that is being made already, once the same artist is announced again', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;
      const { goOn, speak, started } = yield* heldVoice;

      const { spoken, value } = yield* announcing(
        folder,
        Effect.gen(function* () {
          const states = yield* heardStates(4);

          yield* announced(artist('Daft Punk'));
          yield* Deferred.await(started);
          yield* announced(artist('Daft Punk'));
          yield* Effect.yieldNow;
          yield* Deferred.succeed(goOn, undefined);

          return yield* Fiber.join(states);
        }),
        speak,
      );

      assert.deepStrictEqual(value, ['ready', 'preparing', 'preparing', 'ready']);
      assert.deepStrictEqual(spoken, ['Please welcome... Daft Punk!']);
    });
  });

  it.effect('is told as well where who asked for the Show went away before the Stage had answered', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;
      const asked = yield* Deferred.make<void>();

      const { value } = yield* announcing(
        folder,
        Effect.gen(function* () {
          const states = yield* heardStates(3);

          const asking = yield* Effect.forkChild(
            announced(artist('Daft Punk'), {
              ...TAKEN,
              begin: () => {
                return Effect.andThen(Deferred.succeed(asked, undefined), Effect.never);
              },
            }),
          );

          yield* Deferred.await(asked);
          yield* Fiber.interrupt(asking);

          return yield* Fiber.join(states);
        }),
      );

      assert.deepStrictEqual(value, ['ready', 'preparing', 'ready']);
    });
  });

  it.effect('is silent where the announcement could not be made', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;

      const { value } = yield* announcing(
        folder,
        Effect.gen(function* () {
          const states = yield* heardStates(3);

          yield* announced(artist('Daft Punk'));

          return yield* Fiber.join(states);
        }),
        () => {
          return Effect.fail(
            VoiceFailed.make({
              reason: 'the model gave no sound',
            }),
          );
        },
      );

      assert.deepStrictEqual(value, ['ready', 'preparing', 'silent']);
    });
  });

  it.effect('is told at once to who asks later', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;

      const { value } = yield* announcing(
        folder,
        Effect.gen(function* () {
          const { voice } = yield* Announcements;

          return yield* pipe(voice, Stream.take(1), Stream.runCollect);
        }),
      );

      assert.deepStrictEqual(value, ['ready']);
    });
  });
});
