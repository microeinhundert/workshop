import { assert, layer } from '@effect/vitest';
import { hashOf } from '@microeinhundert/perihelion-stage-files';
import { Duration, Effect, FileSystem, Number, Schema, Stream } from 'effect';

import { placeScore } from '#src/features/served-folder/lib/place-score.ts';
import { WrittenExamples } from '#tests/helpers/written-examples.ts';

/**
 * How many bytes come before the samples of a sound.
 */
const HEAD_BYTES = 44;

/**
 * Reads how long a music says its Track is.
 */
const decodeLength = Schema.decodeEffect(
  Schema.fromJsonString(
    Schema.Struct({
      LengthSeconds: Schema.Finite,
      Track: Schema.String,
    }),
  ),
);

/**
 * The loudest of the samples from a second of a sound on, for a hundredth of a second, of 32767.
 */
const loudnessAt = (sound: Uint8Array, seconds: number) => {
  const first = sound.byteOffset + HEAD_BYTES + Math.round(seconds * 48_000) * 2;
  const heard = new Int16Array(sound.buffer.slice(first, first + 960));

  return Number.ReducerMax.combineAll(heard.map(Math.abs));
};

/**
 * How long the command may take to write its Shows: on CI's
 * machines it is more than 5 seconds while coverage is counted.
 */
const WRITING_TIMEOUT = Duration.seconds(30);

layer(WrittenExamples.layer, {
  timeout: WRITING_TIMEOUT,
})('Examples command', (it) => {
  it.effect.each([
    {
      name: 'moments',
    },
    {
      name: 'short',
    },
    {
      name: 'tempo-change',
    },
  ])('writes $name as capture and game serve it, with a sound as long as its music says', ({ name }) => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { folder } = yield* WrittenExamples;
      const placed = yield* placeScore(folder, name);
      const sound = yield* fileSystem.readFile(`${folder}/tracks/${name}/sound.wav`);
      const track = yield* hashOf(Stream.make(sound));
      const text = yield* fileSystem.readFileString(`${folder}/tracks/${name}/music.json`);
      const music = yield* decodeLength(text);

      assert.strictEqual(placed.track, track);
      assert.strictEqual(music.Track, track);
      assert.strictEqual(sound.length, HEAD_BYTES + Math.round(music.LengthSeconds * 48_000) * 2);
    });
  });

  it.effect('lets each Onset be heard when the music says, and nothing before it', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const { folder } = yield* WrittenExamples;

      // The first Onset of this one is a kick at 3 seconds.
      const sound = yield* fileSystem.readFile(`${folder}/tracks/moments/sound.wav`);

      assert.strictEqual(loudnessAt(sound, 2.98), 0);
      assert.isAbove(loudnessAt(sound, 3), 5000);
    });
  });

  it.effect('gives the same files each time and on every machine, with the IDs the docs name', () => {
    return Effect.gen(function* () {
      const { folder } = yield* WrittenExamples;
      const placed = yield* placeScore(folder, 'tempo-change');

      // The page `lights/scores` of the docs and its examples load the Show by these.
      assert.deepStrictEqual(placed, {
        music: 'e6b45a55b9dd86bc0a6618aad3c6a7a6bc1207ad6e099828fd91e12c74f01fb3',
        score: 'c27bf0998782180a067cfe343554da7382907c0421524f7b7694553fc59c41c3',
        track: '9466121434a745f00aa41bac1c142fb5fe831f05cc14d715c577d182a44b9c3c',
      });

      // Every kind of Onset sounds in this one, and no snare in the one above.
      const { track } = yield* placeScore(folder, 'short');

      assert.strictEqual(track, '4905d1905ed1b52cf39299885f12999add5cdcd1898d19a50d5be67b1317d930');
    });
  });
});
