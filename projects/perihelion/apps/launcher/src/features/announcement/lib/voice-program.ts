import { Effect, Function, Schema } from 'effect';
import { WorkerRunner } from 'effect/workers';

import { loadPhonon } from '#src/features/announcement/api/phonon-model.ts';
import { VoiceFailed } from '#src/features/announcement/model/announcement-failures.ts';
import type { AnnouncementSounds } from '#src/features/announcement/model/announcement.ts';
import { dryVoice } from '#src/features/announcement/model/dry-voice.ts';
import { thrownName } from '#src/features/announcement/model/thrown-name.ts';
import { VoiceAnswer, VoiceRequest } from '#src/features/announcement/model/voice-messages.ts';
import { wavFile } from '#src/features/announcement/model/wav-file.ts';

/**
 * Reads what the thread is asked.
 */
const decodeRequest = Schema.decodeUnknownEffect(VoiceRequest);

/**
 * Makes what the model spoke into the file the Stage plays.
 */
const fileOf = Effect.fnUntraced(function* (samples: Float32Array) {
  const voice = yield* Effect.fromOption(dryVoice(samples), () => {
    return VoiceFailed.make({
      reason: 'the model gave no sound',
    });
  });

  return wavFile(voice);
});

/**
 * The answer to a request the voice could not fulfil.
 */
const failedFor = (reason: string) => {
  return Effect.succeed(
    VoiceAnswer.cases.Failed.make({
      reason,
    }),
  );
};

/**
 * Speaks both parts of an announcement, one after the other, and answers whatever becomes of it: who asked would
 * otherwise wait for nothing. A crash is told by its name alone, since its words may name the artist.
 */
const answerTo = Effect.fnUntraced(
  function* ({ bytes, words }: typeof VoiceRequest.Type) {
    const speak = yield* loadPhonon(bytes);
    const greeting = yield* speak(words.greeting);
    const welcome = yield* speak(words.welcome);

    const sounds: AnnouncementSounds = {
      greeting: yield* fileOf(greeting),
      welcome: yield* fileOf(welcome),
    };

    return VoiceAnswer.cases.Spoken.make({
      sounds,
    });
  },
  Effect.catchTag('VoiceFailed', ({ reason }) => {
    return failedFor(reason);
  }),
  Effect.catchDefect((defect) => {
    return Effect.succeed(
      VoiceAnswer.cases.Crashed.make({
        error: thrownName(defect),
      }),
    );
  }),
);

/**
 * The program of the thread the voice speaks in: it answers what it is asked until
 * the thread is closed. The model works for about a second and holds a few hundred
 * megabytes, which the Launcher's own thread has neither time nor room for.
 */
export const voiceProgram = Effect.gen(function* () {
  const { start } = yield* WorkerRunner.WorkerRunnerPlatform;
  const { run, send } = yield* start<VoiceAnswer>();

  yield* run(
    Effect.fnUntraced(function* (port, message) {
      const answer = yield* Effect.matchEffect(decodeRequest(message), {
        onFailure: Function.constant(failedFor('the thread of the voice was asked for something else')),
        onSuccess: answerTo,
      });

      yield* send(port, answer);
    }),
  );
});
