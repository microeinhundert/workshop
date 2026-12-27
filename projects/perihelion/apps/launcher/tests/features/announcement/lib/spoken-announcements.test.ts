import { NodeHttpClient, NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { printedBy } from '@microeinhundert/test-kit';
import { Effect, Layer, Option, String } from 'effect';

import { VoiceFailed, VoiceMissing } from '#src/features/announcement/model/announcement-failures.ts';
import { Announcements } from '#src/features/announcement/model/announcements.ts';
import { announceAll, announcing, artist, heard, launcherFolder, soundsOf } from '#tests/helpers/announcement-runs.ts';

layer(Layer.merge(NodeServices.layer, NodeHttpClient.layerUndici), {
  buildPerTest: true,
})('the announcements', (it) => {
  it.effect('gives the Stage both parts of a named announcement by its ID', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;

      const { value } = yield* announcing(
        folder,
        Effect.gen(function* () {
          const { announce } = yield* Announcements;
          const id = yield* announce(artist('deadmau5'));

          return {
            greeting: yield* heard(id, 'greeting'),
            id,
            welcome: yield* heard(id, 'welcome'),
          };
        }),
      );

      assert.match(value.id, /^[\da-f]{64}$/u);
      assert.deepStrictEqual(value.greeting, {
        status: 200,
        text: 'Ladies and gentlemen.',
        type: 'audio/wav',
      });
      assert.strictEqual(value.welcome.text, 'Please welcome... dead mouse!');
    });
  });

  it.effect.each([
    {
      announced: Option.none(),
      why: 'nobody is known',
    },
    {
      announced: artist('!!!'),
      why: 'the voice cannot say the name',
    },
  ])('gives the generic words where $why', ({ announced }) => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;

      const { value } = yield* announcing(
        folder,
        Effect.gen(function* () {
          const { announce } = yield* Announcements;
          const id = yield* announce(announced);

          return yield* heard(id, 'welcome');
        }),
      );

      assert.strictEqual(value.text, 'Welcome to Perihelion.');
    });
  });

  it.effect.each([
    {
      failure: VoiceMissing.make({
        cause: new Error('no such file'),
        file: 'model.q8.gguf',
      }),
      reason: 'model.q8.gguf cannot be read',
    },
    {
      failure: VoiceFailed.make({
        reason: 'the model gave no sound',
      }),
      reason: 'the model gave no sound',
    },
  ])('gives the Stage nothing where $reason, says so in the log without the name, and tries again the next time', ({ failure, reason }) => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;

      const { logText, value } = yield* printedBy(
        announcing(
          folder,
          Effect.gen(function* () {
            const { announce } = yield* Announcements;
            const id = yield* announce(artist('Daft Punk'));
            const { status } = yield* heard(id, 'welcome');

            yield* announce(artist('Daft Punk'));
            yield* heard(id, 'welcome');

            return status;
          }),
          () => {
            return Effect.fail(failure);
          },
        ),
      );

      assert.strictEqual(value.value, 404);
      assert.lengthOf(value.spoken, 2);
      assert.include(logText, 'announcement_failed');
      assert.include(logText, reason);
      assert.notInclude(logText, 'Daft');
    });
  });

  it.effect('goes on after a voice that crashed', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;

      const { logText, value } = yield* printedBy(
        announcing(folder, announceAll(['Crash', 'Daft Punk']), (words) => {
          if (String.includes(words.welcome, 'Crash')) {
            return Effect.die(new Error('a wire broke'));
          }

          return Effect.succeed(soundsOf(words));
        }),
      );

      const last = yield* announcing(folder, announceAll(['Daft Punk']));

      assert.include(logText, 'the Launcher crashed as it made the announcement');
      assert.lengthOf(value.spoken, 2);
      assert.lengthOf(last.spoken, 0);
    });
  });
});
