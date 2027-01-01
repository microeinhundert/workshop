import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { hashOf } from '@microeinhundert/perihelion-stage-files';
import { failing, printedText, temporaryDirectory, UNSTARTABLE } from '@microeinhundert/test-kit';
import { Array, Effect, FileSystem, Function, Number, Stream } from 'effect';
import { TestConsole } from 'effect/testing';

import { runStage } from '#tests/helpers/stage-runs.ts';

/**
 * How many bytes come before the samples of a sound.
 */
const HEAD_BYTES = 44;

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Sync command', (it) => {
  it.effect('sync track writes six minutes that click on every beat at 128 BPM, the same file each time', () => {
    return Effect.gen(function* () {
      const fileSystem = yield* FileSystem.FileSystem;
      const folder = yield* temporaryDirectory();
      const { lines, result } = yield* runStage(['sync', 'track', `${folder}/shows`]);
      const text = yield* Effect.map(TestConsole.logLines, printedText);
      const file = `${folder}/shows/tracks/clicks/sound.wav`;
      const sound = yield* fileSystem.readFile(file);
      const samples = new Int16Array(Uint8Array.from(sound.subarray(HEAD_BYTES)).buffer);

      /**
       * The loudest of the samples from a second of the sound on, for a fiftieth of a second.
       */
      const loudestFrom = (seconds: number) => {
        const from = Math.round(seconds * 48_000);

        return Number.ReducerMax.combineAll(samples.slice(from, from + 960).map(Math.abs));
      };

      assertSuccess(result, undefined);
      assert.deepStrictEqual(lines, []);
      assert.strictEqual(text, `wrote ${file}`);
      assert.strictEqual(samples.length, 360 * 48_000);
      assert.deepStrictEqual(
        Array.map([0, 1, 96, 767], (beat) => {
          return [loudestFrom(beat * 0.46875) > 16_000, loudestFrom(beat * 0.46875 + 0.021)];
        }),
        Array.replicate([true, 0], 4),
      );

      const track = yield* hashOf(Stream.make(sound));
      assert.strictEqual(track, '2120e67b6556189421165e201cddc603da657e32b2da76466efa972a9600a225');
    });
  });

  it.effect.each([
    {
      answer: failing('Invalid data found when processing input\n'),
      problem: 'Invalid data found when processing input',
      title: 'finds no recording in the file',
    },
    {
      answer: UNSTARTABLE,
      problem: 'it takes ffmpeg, from the package of that name',
      title: 'is not installed',
    },
  ])('sync measure fails with RecordingUnreadable, which names the file and the reason, where ffmpeg $title', ({ answer, problem }) => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory({
        'notes.mov': 'not a recording',
      });

      const { result } = yield* runStage(['sync', 'measure', `${folder}/notes.mov`], Function.identity, Function.constant(answer));
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.strictEqual(failure._tag, 'RecordingUnreadable');
      assert.include(failure.message, `${folder}/notes.mov was not read: `);
      assert.include(failure.message, problem);
    });
  });
});
