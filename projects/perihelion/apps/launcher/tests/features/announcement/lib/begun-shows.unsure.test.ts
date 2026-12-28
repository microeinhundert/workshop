import { NodeHttpClient, NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import type { AnnouncementId } from '@microeinhundert/perihelion-remote-control';
import { Context, Deferred, Duration, Effect, Exit, Fiber, Function, Layer } from 'effect';
import { HttpClient } from 'effect/http';
import { TestClock } from 'effect/testing';

import { type AnnouncedShow, Announcements } from '#src/features/announcement/model/announcements.ts';
import { announced, announcing, artist, heard, heldVoice, launcherFolder, TAKEN } from '#tests/helpers/announcement-runs.ts';

/**
 * A Show whose start fails with a word, which is a refusal only where it says so.
 */
const failing = (word: string): AnnouncedShow<string> => {
  return {
    begin: Function.constant(Effect.fail(word)),
    isRefused: (failure) => {
      return failure === 'refused';
    },
    over: Effect.never,
  };
};

/**
 * Starts a Show without an Opening, as the effect says.
 */
const unannounced = (begin: Effect.Effect<void, string>) => {
  return Announcements.use(({ beginUnannounced }) => {
    return beginUnannounced(begin);
  });
};

/**
 * Asks for the Show of another artist, and goes away before the Stage has answered.
 */
const abandoned = Effect.gen(function* () {
  const asked = yield* Deferred.make<AnnouncementId>();

  const asking = yield* Effect.forkChild(
    announced(artist('Moderat'), {
      ...TAKEN,
      begin: (id) => {
        return Effect.andThen(Deferred.succeed(asked, id), Effect.never);
      },
    }),
  );

  yield* Deferred.await(asked);
  yield* Fiber.interrupt(asking);
});

/**
 * Begins the Show of Justice while the voice still speaks for another, does something, and lets the voice go on: gives
 * what the Stage then gets for Justice.
 */
const heardAfter = Effect.fnUntraced(function* <Failure>(next: Effect.Effect<unknown, Failure, Announcements>) {
  const folder = yield* launcherFolder;
  const { goOn, speak, started } = yield* heldVoice;

  const { value } = yield* announcing(
    folder,
    Effect.gen(function* () {
      yield* announced(artist('Daft Punk'));
      yield* Deferred.await(started);

      const playing = yield* announced(artist('Justice'));

      yield* Effect.exit(next);
      yield* Deferred.succeed(goOn, undefined);

      return yield* heard(playing, 'welcome');
    }),
    speak,
  );

  return value.status;
});

layer(Layer.merge(NodeServices.layer, NodeHttpClient.layerUndici), {
  buildPerTest: true,
})('the announcement of a Show that may play on', (it) => {
  it.effect.each<{
    readonly name: string;
    readonly next: Effect.Effect<unknown, string, Announcements>;
    readonly status: number;
  }>([
    {
      name: 'is kept where who asked for another went away before the Stage had answered',
      next: abandoned,
      status: 200,
    },
    {
      name: 'is kept where the answer to the start of another was lost',
      next: announced(artist('Moderat'), failing('lost')),
      status: 200,
    },
    {
      name: 'is kept where a Show without an Opening was not started',
      next: unannounced(Effect.fail('refused')),
      status: 200,
    },
    {
      name: 'is given up where a Show without an Opening took its place',
      next: unannounced(Effect.void),
      status: 404,
    },
    {
      name: 'is given up where another took its place',
      next: announced(artist('Moderat')),
      status: 404,
    },
  ])('$name', ({ next, status }) => {
    return Effect.gen(function* () {
      const served = yield* heardAfter(next);

      assert.strictEqual(served, status);
    });
  });

  it.effect('is made for a Show whose answer was lost, since the Stage may play it', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;
      const { goOn, speak, started } = yield* heldVoice;
      const asked = yield* Deferred.make<AnnouncementId>();

      const { value } = yield* announcing(
        folder,
        Effect.gen(function* () {
          yield* announced(artist('Daft Punk'));
          yield* Deferred.await(started);

          const failure = yield* Effect.flip(
            announced(artist('Justice'), {
              ...failing('lost'),
              begin: (id) => {
                return Effect.andThen(Deferred.succeed(asked, id), Effect.fail('lost'));
              },
            }),
          );

          const id = yield* Deferred.await(asked);

          yield* Deferred.succeed(goOn, undefined);

          return {
            failure,
            welcome: yield* heard(id, 'welcome'),
          };
        }),
        speak,
      );

      assert.strictEqual(value.failure, 'lost');
      assert.strictEqual(value.welcome.text, 'Please welcome... Justice!');
    });
  });

  it.effect('is made though the voice comes to it while the Show before is still let go', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;
      const { goOn, speak, started } = yield* heldVoice;

      const { value } = yield* announcing(
        folder,
        Effect.gen(function* () {
          const services = yield* Effect.map(Effect.context<Announcements | HttpClient.HttpClient>(), Context.pick(Announcements, HttpClient.HttpClient));
          const first = yield* Deferred.make<AnnouncementId>();

          // Ends only once the voice is through with the first announcement, and so has come to the next.
          const letGo = Effect.gen(function* () {
            const id = yield* Deferred.await(first);

            yield* Deferred.succeed(goOn, undefined);
            yield* heard(id, 'welcome');
          }).pipe(Effect.orDie, Effect.provideContext(services));

          yield* announced(artist('Daft Punk'), {
            ...TAKEN,
            begin: (id) => {
              return Deferred.succeed(first, id);
            },
            over: Effect.onInterrupt(Effect.never, Function.constant(letGo)),
          });
          yield* Deferred.await(started);

          const next = yield* announced(artist('Justice'));

          return yield* heard(next, 'welcome');
        }),
        speak,
      );

      assert.strictEqual(value.text, 'Please welcome... Justice!');
    });
  });

  it.effect('is held on as the Opening before it ends, which was of the same artist and may play on too', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;
      const { goOn, speak, started } = yield* heldVoice;

      const { value } = yield* announcing(
        folder,
        Effect.gen(function* () {
          yield* announced(artist('Daft Punk'));
          yield* Deferred.await(started);

          const id = yield* announced(artist('Justice'), {
            ...TAKEN,
            over: Effect.sleep(Duration.seconds(1)),
          });

          yield* Effect.flip(announced(artist('Justice'), failing('lost')));
          yield* TestClock.adjust(Duration.seconds(1));
          yield* Deferred.succeed(goOn, undefined);

          return yield* heard(id, 'welcome');
        }),
        speak,
      );

      assert.strictEqual(value.text, 'Please welcome... Justice!');
    });
  });

  it.effect('is out of the way before a Show without an Opening is asked for', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;
      const asked = yield* Deferred.make<AnnouncementId>();
      const answers = yield* Deferred.make<void>();
      const nextAsked = yield* Deferred.make<void>();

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
          const next = yield* Effect.forkChild(unannounced(Deferred.succeed(nextAsked, undefined).pipe(Effect.asVoid)));

          // It is spoken, kept, read and served, which gives the next Show time to do what it should not.
          yield* heard(id, 'welcome');

          const isEarly = yield* Deferred.isDone(nextAsked);

          yield* Deferred.succeed(answers, undefined);
          yield* Fiber.join(first);

          const exit = yield* Fiber.await(next);

          return {
            isAsked: Exit.isSuccess(exit),
            isEarly,
          };
        }),
      );

      assert.deepStrictEqual(value, {
        isAsked: true,
        isEarly: false,
      });
    });
  });
});
