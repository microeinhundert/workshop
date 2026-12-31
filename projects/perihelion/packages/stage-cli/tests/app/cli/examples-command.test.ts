import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { hashOf } from '@microeinhundert/perihelion-stage-files';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Effect, FileSystem, Number, Schema, Stream } from 'effect';

import { placeScore } from '#src/features/served-folder/lib/place-score.ts';
import { runStage } from '#tests/helpers/stage-runs.ts';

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

layer(NodeServices.layer)('Examples command', (it) => {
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
      const outside = yield* temporaryDirectory({});
      const folder = `${outside}/shows`;

      yield* runStage(['examples', folder]);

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
      const folder = yield* temporaryDirectory({});

      yield* runStage(['examples', folder]);

      // The first Onset of this one is a kick at 3 seconds.
      const sound = yield* fileSystem.readFile(`${folder}/tracks/moments/sound.wav`);

      assert.strictEqual(loudnessAt(sound, 2.98), 0);
      assert.isAbove(loudnessAt(sound, 3), 5000);
    });
  });

  it.effect('gives the same files each time, so that what was loaded by an ID still has it', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({});

      yield* runStage(['examples', folder]);

      const first = yield* placeScore(folder, 'short');

      yield* runStage(['examples', folder]);

      const again = yield* placeScore(folder, 'short');

      assert.deepStrictEqual(again, first);
    });
  });
});
