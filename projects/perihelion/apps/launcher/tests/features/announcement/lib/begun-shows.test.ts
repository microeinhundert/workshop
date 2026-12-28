import { NodeHttpClient, NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import type { AnnouncementId } from '@microeinhundert/perihelion-remote-control';
import { Deferred, Effect, Fiber, Function, Layer } from 'effect';

import type { AnnouncedShow } from '#src/features/announcement/model/announcements.ts';
import { announced, announcing, artist, heard, heldVoice, launcherFolder, TAKEN } from '#tests/helpers/announcement-runs.ts';

/**
 * A Show the Stage refuses.
 */
const REFUSED: AnnouncedShow<'refused'> = {
  begin: Function.constant(Effect.fail('refused')),
  over: Effect.never,
};

layer(Layer.merge(NodeServices.layer, NodeHttpClient.layerUndici), {
  buildPerTest: true,
})('the announcement of a Show that has begun', (it) => {
  it.effect('is made though it waits for the voice while another is asked for, whose Show the Stage refuses', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;
      const { goOn, speak, started } = yield* heldVoice;

      const { spoken, value } = yield* announcing(
        folder,
        Effect.gen(function* () {
          yield* announced(artist('Daft Punk'));
          yield* Deferred.await(started);

          const playing = yield* announced(artist('Justice'));
          const refusal = yield* Effect.flip(announced(artist('Moderat'), REFUSED));

          yield* Deferred.succeed(goOn, undefined);

          return {
            playing: yield* heard(playing, 'welcome'),
            refusal,
          };
        }),
        speak,
      );

      assert.strictEqual(value.refusal, 'refused');
      assert.strictEqual(value.playing.text, 'Please welcome... Justice!');
      assert.deepStrictEqual(spoken, ['Please welcome... Daft Punk!', 'Please welcome... Justice!']);
    });
  });

  it.effect('is given up where it still waits as its Opening ends or is skipped', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;
      const { goOn, speak, started } = yield* heldVoice;
      const ended = yield* Deferred.make<void>();

      const { spoken, value } = yield* announcing(
        folder,
        Effect.gen(function* () {
          yield* announced(artist('Daft Punk'));
          yield* Deferred.await(started);

          const skipped = yield* announced(artist('Justice'), {
            ...TAKEN,
            over: Deferred.await(ended),
          });

          yield* Deferred.succeed(ended, undefined);
          yield* Effect.yieldNow;
          yield* Deferred.succeed(goOn, undefined);

          return yield* heard(skipped, 'welcome');
        }),
        speak,
      );

      assert.strictEqual(value.status, 404);
      assert.deepStrictEqual(spoken, ['Please welcome... Daft Punk!']);
    });
  });

  it.effect('outlasts the end of the Opening before it, of the same artist too', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;
      const { goOn, speak, started } = yield* heldVoice;
      const ended = yield* Deferred.make<void>();

      const { value } = yield* announcing(
        folder,
        Effect.gen(function* () {
          yield* announced(artist('Daft Punk'));
          yield* Deferred.await(started);
          yield* announced(artist('Justice'), {
            ...TAKEN,
            over: Deferred.await(ended),
          });

          const again = yield* announced(artist('Justice'));

          yield* Deferred.succeed(ended, undefined);
          yield* Effect.yieldNow;
          yield* Deferred.succeed(goOn, undefined);

          return yield* heard(again, 'welcome');
        }),
        speak,
      );

      assert.strictEqual(value.text, 'Please welcome... Justice!');
    });
  });

  it.effect('is made as well where who asked for the Show went away before the Stage had answered', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;
      const { goOn, speak, started } = yield* heldVoice;
      const asked = yield* Deferred.make<AnnouncementId>();

      const { value } = yield* announcing(
        folder,
        Effect.gen(function* () {
          yield* announced(artist('Daft Punk'));
          yield* Deferred.await(started);

          const asking = yield* Effect.forkChild(
            announced(artist('Justice'), {
              ...TAKEN,
              begin: (id) => {
                return Effect.andThen(Deferred.succeed(asked, id), Effect.never);
              },
            }),
          );

          const id = yield* Deferred.await(asked);

          yield* Fiber.interrupt(asking);
          yield* Deferred.succeed(goOn, undefined);

          return yield* heard(id, 'welcome');
        }),
        speak,
      );

      assert.strictEqual(value.text, 'Please welcome... Justice!');
    });
  });

  it.effect('is made for the first of two Shows before the second is asked for', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;
      const asked = yield* Deferred.make<AnnouncementId>();
      const answers = yield* Deferred.make<void>();
      const nextAsked = yield* Deferred.make<AnnouncementId>();

      const { value } = yield* announcing(
        folder,
        Effect.gen(function* () {
          const first = yield* Effect.forkChild(
            announced(artist('Daft Punk'), {
              ...TAKEN,
              begin: (id) => {
                return Effect.andThen(Deferred.succeed(asked, id), Deferred.await(answers));
              },
            }),
          );

          const id = yield* Deferred.await(asked);

          const next = yield* Effect.forkChild(
            announced(artist('Justice'), {
              ...TAKEN,
              begin: (nextId) => {
                return Deferred.succeed(nextAsked, nextId);
              },
            }),
          );

          // It is spoken, kept, read and served, which gives the next Show time to do what it should not.
          const welcome = yield* heard(id, 'welcome');
          const isEarly = yield* Deferred.isDone(nextAsked);

          yield* Deferred.succeed(answers, undefined);
          yield* Fiber.join(first);
          yield* Fiber.join(next);

          return {
            isAsked: yield* Deferred.isDone(nextAsked),
            isEarly,
            welcome: welcome.text,
          };
        }),
      );

      assert.deepStrictEqual(value, {
        isAsked: true,
        isEarly: false,
        welcome: 'Please welcome... Daft Punk!',
      });
    });
  });
});
