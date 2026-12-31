import { NodeHttpClient, NodeRuntime, NodeServices } from '@effect/platform-node';
import { AnnouncementPart } from '@microeinhundert/perihelion-stage-files';
import { Array, Cause, Console, Duration, Effect, Layer, Option, Record, Schema, Stdio } from 'effect';
import { Digest } from 'effect/crypto';
import { HttpClient } from 'effect/http';

import { threadedVoiceLayer } from '#src/features/announcement/api/threaded-voice.ts';
import { AnnouncementWords } from '#src/features/announcement/model/announcement.ts';
import { AnnouncerVoice } from '#src/features/announcement/model/announcer-voice.ts';
import { soundLength } from '#src/features/announcement/model/wav-file.ts';
import { VOICE_FOLDER } from '#tests/helpers/fetched-voice.ts';

/**
 * What the program is to say, as the text of its argument.
 */
export const WordsText = Schema.fromJsonString(AnnouncementWords);

/**
 * What the program finds out, as it prints it: the SHA-256 of each part, and what came of a request.
 */
export const FindingsText = Schema.fromJsonString(
  Schema.Struct({
    greeting: Schema.String,
    request: Schema.String,
    seconds: Schema.Record(AnnouncementPart, Schema.Finite),
    welcome: Schema.String,
  }),
);

/**
 * Reads what to say.
 */
const decodeWords = Schema.decodeUnknownEffect(WordsText);

/**
 * Writes what the program found out.
 */
const encodeFindings = Schema.encodeEffect(FindingsText);

/**
 * What comes of a request for this very machine, so that a test sees whether the program may use the network at all.
 */
const requested = HttpClient.get('http://127.0.0.1:47111/').pipe(
  Effect.as('answered'),
  Effect.catch((error) => {
    return Effect.succeed(Cause.pretty(Cause.fail(error)));
  }),
);

/**
 * Speaks the words of its argument with the real voice, as the Launcher does, and prints what it found out: a program
 * of its own, so that a test can start it with fewer rights.
 */
const program = Effect.gen(function* () {
  const digest = yield* Digest.Digest;
  const stdio = yield* Stdio.Stdio;
  const programArguments = yield* stdio.args;
  const words = yield* decodeWords(Option.getOrUndefined(Array.head(programArguments)));

  const sounds = yield* AnnouncerVoice.use(({ speak }) => {
    return speak(words);
  });

  const hashes = yield* Effect.all(
    Record.map(sounds, (sound) => {
      return digest.digestHex(Digest.sha256, sound);
    }),
    {
      concurrency: 'unbounded',
    },
  );

  const request = yield* requested;

  const findings = yield* encodeFindings({
    ...hashes,
    request,
    seconds: Record.map(sounds, (sound) => {
      return Duration.toSeconds(soundLength(sound.byteLength));
    }),
  });

  yield* Console.log(findings);
});

/**
 * The voice, in the thread the Launcher starts for it.
 */
const voiceLayer = threadedVoiceLayer({
  folder: VOICE_FOLDER,
  program: `${import.meta.dirname}/../../src/app/voice-thread.ts`,
});

if (import.meta.main) {
  program.pipe(Effect.provide(Layer.mergeAll(voiceLayer, Digest.layerWebCrypto, NodeHttpClient.layerUndici).pipe(Layer.provideMerge(NodeServices.layer))), NodeRuntime.runMain());
}
