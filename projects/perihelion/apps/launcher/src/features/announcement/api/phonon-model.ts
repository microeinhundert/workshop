import { thrownText } from '@microeinhundert/effect-kit';
import { Array, Effect, pipe, Predicate, Schema, Stream } from 'effect';
import { initSync, Model } from 'phonon-tts/raw';

import { VoiceFailed } from '#src/features/announcement/model/announcement-failures.ts';
import { thrownName } from '#src/features/announcement/model/thrown-name.ts';
import type { VoiceBytes } from '#src/features/announcement/model/voice-messages.ts';

/**
 * How the model speaks: a little slower than it would by itself, as an announcer does.
 */
const CONDITIONS: readonly string[] = ['duration_delta=0.15'];

/**
 * How freely the model speaks. The owner chose the voice at this value and {@link SEED}.
 */
const TEMPERATURE = 0.3;

/**
 * What the model's chance begins from: always the same, so that the same words always sound the same.
 */
const SEED = 4_242_424_242_424_242n;

/**
 * Reads a piece of sound the model gives, none where it has said all.
 */
const decodePiece = Schema.decodeUnknownEffect(Schema.UndefinedOr(Schema.instanceOf(Float32Array)));

/**
 * Turns what the model threw as it loaded into the failure of the voice. It has not been given any words by then, so
 * its own may stand in a log.
 */
const notLoaded = (cause: unknown) => {
  return VoiceFailed.make({
    cause,
    reason: `the model did not load: ${thrownText(cause)}`,
  });
};

/**
 * Turns what the model threw as it spoke into the failure of the voice. Its reason leaves out the model's own words,
 * which may name the artist.
 */
const brokeOff = (cause: unknown) => {
  return VoiceFailed.make({
    cause,
    reason: `the model broke off with ${thrownName(cause)}`,
  });
};

/**
 * Puts the pieces of a sound together.
 */
const joined = (pieces: readonly Float32Array[]) => {
  return Float32Array.from(Array.flatMap(pieces, Array.fromIterable));
};

/**
 * Loads the model with its one voice: gives both, the voice as the number the model knows it by.
 */
const loadVoice = Effect.fnUntraced(function* ({ config, model, runtime, tokenizer, voice }: VoiceBytes) {
  const loaded = yield* Effect.tryPromise({
    catch: notLoaded,
    try: () => {
      initSync({
        module: runtime,
      });

      return Model.load(model, tokenizer, config, 'q8', 'en', 'default', Array.fromIterable(CONDITIONS), 'cpu');
    },
  });

  const speaker = yield* Effect.try({
    catch: notLoaded,
    try: () => {
      return loaded.add_voice(voice);
    },
  });

  return {
    loaded,
    speaker,
  };
});

/**
 * What the model says of the text it was last given: sentence by sentence, and each in pieces of 80 ms, until it gives
 * no more.
 */
const piecesOf = (loaded: Model) => {
  /**
   * The next piece of the sentence the model is at.
   */
  const piece = Effect.gen(function* () {
    const given: unknown = yield* Effect.tryPromise({
      catch: brokeOff,
      try: () => {
        return loaded.generation_step();
      },
    });

    return yield* Effect.mapError(decodePiece(given), brokeOff);
  });

  const sentence = Effect.try({
    catch: brokeOff,
    try: () => {
      return loaded.next_chunk();
    },
  });

  return pipe(
    Stream.fromEffectRepeat(sentence),
    Stream.takeWhile(Predicate.isNotUndefined),
    Stream.flatMap(() => {
      return Stream.takeWhile(Stream.fromEffectRepeat(piece), Predicate.isNotUndefined);
    }),
  );
};

/**
 * Loads the model with its one voice into this thread, which it holds up as long as it works: gives what speaks a text,
 * as samples between -1 and 1. The model takes one text at a time.
 */
export const loadPhonon = Effect.fn('loadPhonon')(function* (bytes: VoiceBytes) {
  const { loaded, speaker } = yield* loadVoice(bytes);

  return Effect.fnUntraced(function* (text: string) {
    yield* Effect.try({
      catch: brokeOff,
      try: () => {
        return loaded.start_generation(speaker, text, TEMPERATURE, SEED);
      },
    });

    const pieces = yield* Stream.runCollect(piecesOf(loaded));

    return joined(pieces);
  });
});
