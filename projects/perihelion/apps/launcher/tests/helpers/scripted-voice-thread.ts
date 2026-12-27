import { NodeRuntime, NodeWorkerRunner } from '@effect/platform-node';
import { Array, Effect, Function, Match, pipe, Record, Schema } from 'effect';
import { WorkerRunner } from 'effect/workers';

import { VoiceAnswer, VoiceRequest } from '#src/features/announcement/model/voice-messages.ts';
import { hang } from '#tests/helpers/hanging-voice.ts';

/**
 * Reads what the thread is asked.
 */
const decodeRequest = Schema.decodeUnknownEffect(VoiceRequest);

/**
 * The answer of a voice that works: what it was handed in place of the greeting, so that a test sees that every file
 * arrived.
 */
const spoken = ({ bytes, words }: typeof VoiceRequest.Type) => {
  const files = pipe(
    Record.toEntries(bytes),
    Array.map(([name, file]) => {
      return `${name}: ${new TextDecoder().decode(file)}`;
    }),
    Array.join(', '),
  );

  return VoiceAnswer.cases.Spoken.make({
    sounds: {
      greeting: new TextEncoder().encode(files),
      welcome: new TextEncoder().encode(words.welcome),
    },
  });
};

/**
 * What the thread answers to a request, by the greeting it is to speak: as a voice that says why it does not work, one
 * that answers with something else, one that never answers, one that crashed, and one that works.
 */
const answerTo = (request: typeof VoiceRequest.Type) => {
  return Match.value(request.words.greeting).pipe(
    Match.when('refuses', () => {
      return Effect.succeed(
        VoiceAnswer.cases.Failed.make({
          reason: 'the model did not load: it is no model',
        }),
      );
    }),
    Match.when('babbles', Function.constant(Effect.succeed('la la la'))),
    Match.when('hangs', Function.constant(hang)),
    Match.when('crashes', () => {
      return Effect.succeed(
        VoiceAnswer.cases.Crashed.make({
          error: 'RangeError',
        }),
      );
    }),
    Match.orElse(() => {
      return Effect.succeed(spoken(request));
    }),
  );
};

/**
 * A stand-in for the thread of the voice, which needs no model.
 */
Effect.gen(function* () {
  const { start } = yield* WorkerRunner.WorkerRunnerPlatform;
  const { run, send } = yield* start();

  yield* run(
    Effect.fnUntraced(function* (port, message) {
      const request = yield* decodeRequest(message);
      const answer = yield* answerTo(request);

      yield* send(port, answer);
    }),
  );
}).pipe(Effect.provide(NodeWorkerRunner.layer), NodeRuntime.runMain());
