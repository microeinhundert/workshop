import { NodeHttpClient, NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Deferred, Effect, Fiber, Function, Layer, Number, Ref } from 'effect';

import { Announcements } from '#src/features/announcement/model/announcements.ts';
import { announceAll, announced, announcing, artist, heard, heldVoice, launcherFolder, TAKEN } from '#tests/helpers/announcement-runs.ts';

layer(Layer.merge(NodeServices.layer, NodeHttpClient.layerUndici), {
  buildPerTest: true,
})('the turns of the announcements', (it) => {
  it.effect('has one voice speak at a time, lets the Stage wait for it, and gives a kept announcement meanwhile', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;
      const { goOn, speak, started } = yield* heldVoice;
      const answered = yield* Deferred.make<void>();
      const speaking = yield* Ref.make(0);

      yield* announcing(folder, announceAll(['Kept']));

      const { spoken, value } = yield* announcing(
        folder,
        Effect.gen(function* () {
          const first = yield* announced(artist('Daft Punk'));

          yield* Deferred.await(started);

          const waiting = yield* Effect.forkChild(Effect.tap(heard(first, 'welcome'), Deferred.succeed(answered, undefined)), {
            startImmediately: true,
          });

          yield* announced(artist('Justice'));

          // Each is read from the disk and served, which gives the others time to do what they should not.
          yield* announceAll(['Kept', 'Kept', 'Kept']);

          const isAnswered = yield* Deferred.isDone(answered);
          const voices = yield* Ref.get(speaking);
          const second = yield* announced(artist('Justice'));

          yield* Deferred.succeed(goOn, undefined);

          return {
            first: yield* Fiber.join(waiting),
            isAnswered,
            second: yield* heard(second, 'welcome'),
            voices,
          };
        }),
        (words) => {
          return Effect.andThen(Ref.update(speaking, Number.increment), speak(words));
        },
      );

      assert.isFalse(value.isAnswered);
      assert.strictEqual(value.voices, 1);
      assert.strictEqual(value.first.text, 'Please welcome... Daft Punk!');
      assert.strictEqual(value.second.text, 'Please welcome... Justice!');
      assert.lengthOf(spoken, 2);
    });
  });

  it.effect('gives up a name that still waits for the voice once the next Show has begun, and makes it where it is asked for again', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;
      const { goOn, speak, started } = yield* heldVoice;

      const { spoken, value } = yield* announcing(
        folder,
        Effect.gen(function* () {
          const first = yield* announced(artist('Daft Punk'));

          yield* Deferred.await(started);

          const givenUp = yield* announced(artist('Justice'));

          yield* announced(artist('Moderat'));

          const last = yield* announced(artist('Bicep'));

          yield* Deferred.succeed(goOn, undefined);

          const answers = {
            first: yield* heard(first, 'welcome'),
            givenUp: yield* heard(givenUp, 'welcome'),
            last: yield* heard(last, 'welcome'),
          };

          yield* announced(artist('Justice'));

          return {
            ...answers,
            again: yield* heard(givenUp, 'welcome'),
          };
        }),
        speak,
      );

      assert.deepStrictEqual(spoken, ['Please welcome... Daft Punk!', 'Please welcome... Bicep!', 'Please welcome... Justice!']);
      assert.strictEqual(value.first.text, 'Please welcome... Daft Punk!');
      assert.strictEqual(value.givenUp.status, 404);
      assert.strictEqual(value.last.text, 'Please welcome... Bicep!');
      assert.strictEqual(value.again.text, 'Please welcome... Justice!');
    });
  });

  it.effect('breaks off the voice as the Launcher quits, and still gives an ID to who asks then', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;
      const started = yield* Deferred.make<void>();
      const brokenOff = yield* Deferred.make<void>();

      const { value: announce } = yield* announcing(
        folder,
        Effect.gen(function* () {
          const announcements = yield* Announcements;

          yield* announced(artist('Daft Punk'));
          yield* Deferred.await(started);

          return announcements.announce;
        }),
        () => {
          return Deferred.succeed(started, undefined).pipe(Effect.andThen(Effect.never), Effect.onInterrupt(Function.constant(Deferred.succeed(brokenOff, undefined))));
        },
      );

      const isBrokenOff = yield* Deferred.isDone(brokenOff);
      const late = yield* announce(artist('Justice'), TAKEN);

      assert.isTrue(isBrokenOff);
      assert.match(late, /^[\da-f]{64}$/u);
    });
  });
});
