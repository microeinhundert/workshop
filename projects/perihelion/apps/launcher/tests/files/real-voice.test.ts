import { NodeServices } from '@effect/platform-node';
import { assert, inject, layer } from '@effect/vitest';
import { PROCESS_GRACE, runProcess } from '@microeinhundert/effect-kit';
import { Duration, Effect, Option, Schema } from 'effect';
import { ChildProcess } from 'effect/process';

import { type AnnouncementWords, announcementWords, LONGEST_WELCOME } from '#src/features/announcement/model/announcement.ts';
import { THIS_PLATFORM } from '#src/features/install/api/this-platform.ts';
import { FindingsText, WordsText } from '#tests/helpers/speaking-program.ts';

/**
 * How long a case may take, which loads the model in a program of its own.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.minutes(1));

/**
 * The rights of a program that may read files and start threads,
 * and nothing else: no address, this machine's own included.
 */
const WITHOUT_NETWORK = ['--permission', '--allow-fs-read=*', '--allow-worker'];

/**
 * Whether this machine speaks the very samples the owner heard, which were made on Apple silicon: the model's
 * arithmetic rounds otherwise on another processor, so the voice is the same there and its samples are not.
 */
const SPEAKS_AS_HEARD = THIS_PLATFORM === 'darwin-arm64';

/**
 * How far the length of what is said may lie from what it is on Apple silicon, seconds.
 */
const LENGTH_TOLERANCE = 0.1;

/**
 * Checks that a sound is the one the owner heard, by its hash, where this machine can tell.
 */
const assertAsHeard = (sound: string, heard: string) => {
  if (SPEAKS_AS_HEARD) {
    assert.strictEqual(sound, heard);
  }
};

/**
 * Writes what the program is to say.
 */
const encodeWords = Schema.encodeEffect(WordsText);

/**
 * Reads what the program printed.
 */
const decodeFindings = Schema.decodeEffect(FindingsText);

/**
 * Speaks the words with the real voice in a program without the network.
 */
const spokenOffline = Effect.fnUntraced(function* (words: AnnouncementWords) {
  const text = yield* encodeWords(words);

  const { exitCode, stderr, stdout } = yield* runProcess(
    ChildProcess.make('node', [...WITHOUT_NETWORK, `${import.meta.dirname}/../helpers/speaking-program.ts`, text], {
      extendEnv: true,
      forceKillAfter: PROCESS_GRACE,
      stdin: 'ignore',
    }),
  );

  assert.strictEqual(exitCode, 0, stderr);

  return yield* decodeFindings(stdout);
});

layer(NodeServices.layer, {
  excludeTestServices: true,
})('the real voice', (it) => {
  // The hashes are of the very sounds the owner chose the voice by, on Apple
  // silicon. Where one changes on purpose, listen to it and raise `VOICE_VERSION`.
  it.effect.skipIf(!inject('isVoiceFetched'))(
    'speaks an artist without the network, as the owner heard it',
    () => {
      return Effect.gen(function* () {
        const words = announcementWords(
          Option.some({
            name: 'Daft Punk',
            sayAs: Option.none(),
          }),
        );

        const { greeting, request, seconds, welcome } = yield* spokenOffline(words);

        assert.include(request, 'ERR_ACCESS_DENIED');
        // The greeting is one sentence, and the Stage gives it 3.75 s.
        assert.closeTo(seconds.greeting, 1.59, LENGTH_TOLERANCE);
        assert.closeTo(seconds.welcome, 2.99, LENGTH_TOLERANCE);
        assertAsHeard(greeting, 'c80a539bf8c8daa8dc58e56ec649d0d997802e23abc3e9ee28c505398eadc540');
        assertAsHeard(welcome, 'd7ab33b7df474844ce5602ac458b5dd4ca355222e1cdef32df80314cb83dda3d');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect.skipIf(!inject('isVoiceFetched'))(
    'speaks the generic words without the network, as the owner heard them',
    () => {
      return Effect.gen(function* () {
        const { request, welcome } = yield* spokenOffline(announcementWords(Option.none()));

        assert.include(request, 'ERR_ACCESS_DENIED');
        assertAsHeard(welcome, 'bd8a54e162e2295ec7e5be18a1267b5ed2d52ce775dcd1a84f8ff9d51877f254');
      });
    },
    CASE_TIMEOUT,
  );

  it.effect.skipIf(!inject('isVoiceFetched'))(
    'takes longer for a name the fields let through than the Opening has room for',
    () => {
      return Effect.gen(function* () {
        const words = announcementWords(
          Option.some({
            name: 'Sharon Jones and the Dap Kings with the Budos Band',
            sayAs: Option.none(),
          }),
        );

        const { seconds } = yield* spokenOffline(words);

        assert.strictEqual(words.welcome, 'Please welcome... Sharon Jones and the Dap Kings with the Budos Band!');
        assert.closeTo(seconds.welcome, 5.58, LENGTH_TOLERANCE);
        assert.isAbove(seconds.welcome, Duration.toSeconds(LONGEST_WELCOME));
      });
    },
    CASE_TIMEOUT,
  );
});
