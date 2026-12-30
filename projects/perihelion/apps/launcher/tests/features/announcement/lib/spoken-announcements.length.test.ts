import { NodeHttpClient, NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { printedBy } from '@microeinhundert/test-kit';
import { Array, Deferred, Duration, Effect, Fiber, Function, Layer, Option } from 'effect';
import { Digest } from 'effect/crypto';
import { TestClock } from 'effect/testing';

import { idOf } from '#src/features/announcement/lib/made-announcements.ts';
import { VoiceFailed } from '#src/features/announcement/model/announcement-failures.ts';
import { type AnnouncementWords, announcementWords, LONGEST_WELCOME } from '#src/features/announcement/model/announcement.ts';
import { announced, announcing, artist, heard, heardStates, heldVoiceOf, launcherFolder, soundsLasting, soundsOf, TAKEN } from '#tests/helpers/announcement-runs.ts';

/**
 * The generic welcome.
 */
const GENERIC = 'Welcome to Perihelion.';

/**
 * The sounds of a welcome that lasts so long for an artist, and is short for the generic words.
 */
const soundsFor = (length: Duration.Duration) => {
  return (words: AnnouncementWords) => {
    if (words.welcome === GENERIC) {
      return soundsOf(words);
    }

    return soundsLasting(words, length);
  };
};

/**
 * A Show whose Opening ends after a second.
 */
const ENDING = {
  ...TAKEN,
  over: Effect.sleep(Duration.seconds(1)),
};

/**
 * A voice whose welcome for an artist lasts so long, and whose generic welcome is short.
 */
const speakingFor = (length: Duration.Duration) => {
  return (words: AnnouncementWords) => {
    return Effect.succeed(soundsFor(length)(words));
  };
};

/**
 * A Show the Stage does not answer for, which may have begun.
 */
const UNANSWERED = {
  begin: Function.constant(Effect.fail('unanswered')),
  isRefused: Function.constFalse,
  over: Effect.never,
};

/**
 * A welcome that is too long by one sample.
 */
const TOO_LONG = Duration.sum(LONGEST_WELCOME, Duration.micros(42n));

/**
 * Has an artist announced and gives what the Stage gets for both parts, and how the voice was told to be.
 */
const announcedAndHeard = Effect.fnUntraced(function* (name: string) {
  const states = yield* heardStates(3);
  const id = yield* announced(artist(name));
  const welcome = yield* heard(id, 'welcome');
  const greeting = yield* heard(id, 'greeting');

  return {
    greeting,
    states: yield* Fiber.join(states),
    welcome,
  };
});

layer(Layer.mergeAll(NodeServices.layer, NodeHttpClient.layerUndici, Digest.layerWebCrypto), {
  buildPerTest: true,
})('a welcome that is too long', (it) => {
  it.effect('is replaced by the generic words under its own ID, and the person is told', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;
      const { logText, value: run } = yield* printedBy(announcing(folder, announcedAndHeard('Daft Punk'), speakingFor(TOO_LONG)));
      const { spoken, value } = run;

      assert.deepStrictEqual(spoken, ['Please welcome... Daft Punk!', GENERIC]);
      assert.deepStrictEqual([value.welcome.status, value.welcome.text], [200, GENERIC]);
      assert.deepStrictEqual([value.greeting.status, value.greeting.text], [200, 'Ladies and gentlemen.']);
      assert.deepStrictEqual(value.states, ['ready', 'preparing', 'tooLong']);
      assert.include(logText, 'announcement_too_long');
      assert.notInclude(logText, 'Daft Punk');
    });
  });

  it.effect('is served as it is where it lasts exactly as long as the Stage is given', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;
      const { spoken, value } = yield* announcing(folder, announcedAndHeard('Daft Punk'), speakingFor(LONGEST_WELCOME));

      assert.deepStrictEqual(spoken, ['Please welcome... Daft Punk!']);
      assert.strictEqual(value.welcome.text, 'Please welcome... Daft Punk!');
      assert.deepStrictEqual(value.states, ['ready', 'preparing', 'ready']);
    });
  });

  it.effect('is not served either where it was kept before, and nothing is spoken again for it', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;

      yield* announcing(folder, announcedAndHeard('Daft Punk'), speakingFor(TOO_LONG));

      const { spoken, value } = yield* announcing(folder, announcedAndHeard('Daft Punk'), speakingFor(TOO_LONG));

      assert.deepStrictEqual(spoken, []);
      assert.strictEqual(value.welcome.text, GENERIC);
      assert.deepStrictEqual(value.states, ['ready', 'preparing', 'tooLong']);
    });
  });

  it.effect('leaves the Opening without a voice where the generic words cannot be made in its place', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;

      const { value } = yield* announcing(folder, announcedAndHeard('Daft Punk'), (words) => {
        if (words.welcome === GENERIC) {
          return Effect.fail(
            VoiceFailed.make({
              reason: 'a test has it fail',
            }),
          );
        }

        return Effect.succeed(soundsLasting(words, TOO_LONG));
      });

      assert.deepStrictEqual([value.welcome.status, value.greeting.status], [404, 404]);
      assert.deepStrictEqual(value.states, ['ready', 'preparing', 'silent']);
    });
  });

  it.effect('has the generic words left unspoken where the Opening it stood in for ended meanwhile', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;
      const { goOn, speak, started } = yield* heldVoiceOf(soundsFor(TOO_LONG));

      const { spoken, value } = yield* announcing(
        folder,
        Effect.gen(function* () {
          const ended = yield* announced(artist('Daft Punk'), ENDING);

          // The voice is at the name as the Opening ends, so the name is made, and nobody wants what would replace it.
          yield* Deferred.await(started);
          yield* TestClock.adjust(Duration.seconds(1));
          yield* Deferred.succeed(goOn, undefined);

          return yield* heard(ended, 'welcome');
        }),
        speak,
      );

      assert.strictEqual(value.status, 404);
      assert.deepStrictEqual(spoken, ['Please welcome... Daft Punk!']);
    });
  });

  it.effect('has the generic words spoken once where several names at once are too long', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;
      const { goOn, speak, started } = yield* heldVoiceOf(soundsFor(TOO_LONG));

      const { spoken, value } = yield* announcing(
        folder,
        Effect.gen(function* () {
          // The Stage answers none of them, so each may have begun and all three stay wanted.
          const ids = yield* Effect.forEach(
            ['Daft Punk', 'Justice', 'Moderat'],
            Effect.fnUntraced(function* (name) {
              yield* Effect.flip(announced(artist(name), UNANSWERED));

              return yield* idOf(announcementWords(artist(name)));
            }),
            {
              concurrency: 1,
            },
          );

          // The voice is still at the first name, so the other two wait before the generic words of any: each of the
          // three then finds them not kept and waits for a turn to make them.
          yield* Deferred.await(started);
          yield* Deferred.succeed(goOn, undefined);

          return yield* Effect.forEach(
            ids,
            (id) => {
              return heard(id, 'welcome');
            },
            {
              concurrency: 1,
            },
          );
        }),
        speak,
      );

      assert.deepStrictEqual(
        Array.map(value, (welcome) => {
          return welcome.text;
        }),
        [GENERIC, GENERIC, GENERIC],
      );
      assert.lengthOf(
        Array.filter(spoken, (welcome) => {
          return welcome === GENERIC;
        }),
        1,
      );
    });
  });

  it.effect('is never held against the generic words themselves, which nothing could replace', () => {
    return Effect.gen(function* () {
      const folder = yield* launcherFolder;

      const { spoken, value } = yield* announcing(
        folder,
        Effect.gen(function* () {
          const states = yield* heardStates(3);
          const id = yield* announced(Option.none());
          const welcome = yield* heard(id, 'welcome');

          return {
            ...welcome,
            states: yield* Fiber.join(states),
          };
        }),
        (words) => {
          return Effect.succeed(soundsLasting(words, TOO_LONG));
        },
      );

      assert.deepStrictEqual(spoken, [GENERIC]);
      assert.deepStrictEqual([value.status, value.text], [200, GENERIC]);
      assert.deepStrictEqual(value.states, ['ready', 'preparing', 'ready']);
    });
  });
});
