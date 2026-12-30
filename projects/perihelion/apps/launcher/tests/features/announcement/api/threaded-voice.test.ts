import { NodeServices } from '@effect/platform-node';
import { assert, describe, layer } from '@effect/vitest';
import { provideBuilt } from '@microeinhundert/effect-kit';
import { forkUntilSleeping, temporaryDirectory } from '@microeinhundert/test-kit';
import { Cause, Deferred, Duration, Effect, Fiber } from 'effect';
import { TestClock } from 'effect/testing';

import { threadedVoiceLayer } from '#src/features/announcement/api/threaded-voice.ts';
import { VoiceFailed, VoiceMissing } from '#src/features/announcement/model/announcement-failures.ts';
import { AnnouncerVoice } from '#src/features/announcement/model/announcer-voice.ts';
import { untilHanging } from '#tests/helpers/hanging-voice.ts';

/**
 * The folder of the tests' helpers.
 */
const HELPERS = `${import.meta.dirname}/../../../helpers`;

/**
 * How long a case may take on a machine that is busy: nearly each
 * starts a thread, and one loads all that the Launcher speaks with.
 */
const CASE_TIMEOUT = Duration.toMillis(Duration.seconds(30));

/**
 * The files of a voice, each with a text of its own in place of a model.
 */
const FILES = {
  'config.json': 'c',
  'model.q8.gguf': 'm',
  'phonon_tts_bg.wasm': 'r',
  'tokenizer.json': 't',
  'vyrmathrax.safetensors': 'v',
};

/**
 * Has a voice speak that behaves as the greeting says: gives both parts as text.
 */
const spoken = Effect.fnUntraced(function* (greeting: string, files: { readonly [Name in string]: string } = FILES, program = 'scripted-voice-thread.ts') {
  const folder = yield* temporaryDirectory(files);

  const sounds = yield* AnnouncerVoice.use(({ speak }) => {
    return speak({
      greeting,
      welcome: 'Welcome.',
    });
  }).pipe(
    provideBuilt(
      threadedVoiceLayer({
        folder,
        program: `${HELPERS}/${program}`,
      }),
    ),
  );

  return {
    greeting: new TextDecoder().decode(sounds.greeting),
    welcome: new TextDecoder().decode(sounds.welcome),
  };
});

describe(
  'threadedVoiceLayer',
  {
    timeout: CASE_TIMEOUT,
  },
  () => {
    layer(NodeServices.layer)((it) => {
      it.effect('hands the thread the files of the voice and the words, and gives what it answers', () => {
        return Effect.gen(function* () {
          const sounds = yield* spoken('speaks');

          assert.deepStrictEqual(sounds, {
            greeting: 'config: c, model: m, runtime: r, tokenizer: t, voice: v',
            welcome: 'Welcome.',
          });
        });
      });

      it.effect('names the file that is missing, before it starts a thread', () => {
        return Effect.gen(function* () {
          const failure = yield* Effect.flip(spoken('speaks', {}, 'no-thread-at-all.ts'));

          assert.instanceOf(failure, VoiceMissing);
          assert.property(FILES, failure.file);
        });
      });

      it.effect.each([
        { greeting: 'refuses', reason: 'the model did not load: it is no model' },
        { greeting: 'babbles', reason: 'answered with something else' },
      ])('fails where the thread $greeting', ({ greeting, reason }) => {
        return Effect.gen(function* () {
          const failure = yield* Effect.flip(spoken(greeting));

          assert.instanceOf(failure, VoiceFailed);
          assert.include(failure.reason, reason);
        });
      });

      it.effect('fails where the thread ends before it answers', () => {
        return Effect.gen(function* () {
          const failure = yield* Effect.flip(spoken('speaks', FILES, 'no-thread-at-all.ts'));

          assert.instanceOf(failure, VoiceFailed);
          assert.strictEqual(failure.reason, 'the thread of the voice ended with Error: An error event was emitted');
        });
      });

      it.effect('tells a crash of the thread as a crash', () => {
        return Effect.gen(function* () {
          const crash = yield* Effect.catchDefect(spoken('crashes'), Effect.succeed);

          assert.instanceOf(crash, VoiceFailed);
          // What a log and a report say of a crash.
          assert.include(Cause.pretty(Cause.die(crash)), 'the thread of the voice crashed with RangeError');
        });
      });

      it.effect('says that the model did not load where its files hold none', () => {
        return Effect.gen(function* () {
          const failure = yield* Effect.flip(spoken('Daft Punk', FILES, '../../src/app/voice-thread.ts'));

          assert.instanceOf(failure, VoiceFailed);
          assert.include(failure.reason, 'the model did not load');
          assert.notInclude(failure.reason, 'Daft');
        });
      });

      it.effect('gives up on a thread that hangs, and is done only once it has ended it', () => {
        return Effect.gen(function* () {
          const limit = Duration.seconds(25);
          const grace = Duration.millis(500);
          const ended = yield* Deferred.make<void>();

          const hanging = yield* Effect.forkChild(untilHanging, {
            startImmediately: true,
          });

          const run = yield* forkUntilSleeping(Effect.ensuring(Effect.flip(spoken('hangs')), Deferred.succeed(ended, undefined)), limit);

          yield* Fiber.join(hanging);
          yield* TestClock.adjust(limit);

          const isEndedAtOnce = yield* Deferred.isDone(ended);

          assert.isFalse(isEndedAtOnce);

          yield* TestClock.adjust(grace);

          const failure = yield* Fiber.join(run);

          assert.instanceOf(failure, VoiceFailed);
          assert.strictEqual(failure.reason, 'the voice took longer than 25s');
        });
      });
    });
  },
);
