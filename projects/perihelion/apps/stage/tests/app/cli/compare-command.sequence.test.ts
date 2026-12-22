import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, Path, Schema } from 'effect';
import { TestConsole } from 'effect/testing';

import { ImagesUnlike, SequenceTooShort } from '#src/features/comparison/model/comparison-failures.ts';
import { asPrinted } from '#tests/helpers/command-runs.ts';
import { writeGrey } from '#tests/helpers/grey-images.ts';
import { runStage } from '#tests/helpers/stage-runs.ts';

/**
 * Reads the JSON `compare sequence` printed.
 */
const decodeReport = Schema.decodeUnknownEffect(Schema.fromJsonString(Schema.JsonObject));

/**
 * A folder of frames of 4 × 4 pixels, each of one of the greys given, numbered from 0 as the engine names them, beside
 * a note that is no frame.
 */
const framesOf = Effect.fnUntraced(function* (greys: readonly number[]) {
  const path = yield* Path.Path;

  const folder = yield* temporaryDirectory({
    'notes.txt': 'not a frame',
  });

  yield* Effect.forEach(
    greys,
    (grey, index) => {
      return writeGrey({
        file: path.join(folder, `MovieFrame0000${index}.png`),
        grey,
        height: 4,
        width: 4,
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return folder;
});

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Compare sequence command', (it) => {
  it.effect('compare sequence prints, as JSON, the mean and the largest change from frame to frame in 255ths, and what the brightness does, for the whole frame and for each region of the grid', () => {
    return Effect.gen(function* () {
      const folder = yield* framesOf([100, 103, 101]);
      const { lines, result } = yield* runStage(['compare', 'sequence', folder, '--grid', '1']);
      const printed = yield* TestConsole.logLines;
      const report = yield* decodeReport(Array.join(Array.map(printed, globalThis.String), '\n'));

      const change = {
        brightness: {
          highest: 103,
          largestStep: 3,
          lowest: 100,
          mean: 101.3333,
        },
        largest: 3,
        largestAt: 'MovieFrame00001.png',
        mean: 2.5,
      };

      assertSuccess(result, undefined);
      assert.deepStrictEqual(lines, []);
      assert.deepStrictEqual(report, {
        ...change,
        frames: 3,
        grid: 1,
        height: 4,
        regions: [
          {
            ...change,
            column: 1,
            row: 1,
          },
        ],
        width: 4,
      });
    });
  });

  it.effect('compare sequence fails with SequenceTooShort, naming the folder and what writes one, where it holds fewer than two frames', () => {
    return Effect.gen(function* () {
      const folder = yield* framesOf([100]);
      const { result } = yield* runStage(['compare', 'sequence', folder]);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        asPrinted(
          SequenceTooShort.make({
            message: `${folder} holds 1 frame (.png), and a change from frame to frame takes two: write a sequence with \`npm run unreal:capture -- --sequence <frames>\`.`,
          }),
        ),
      );
    });
  });

  it.effect('compare sequence fails with ImagesUnlike, naming the frame that differs in size', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const folder = yield* framesOf([100, 100]);
      const second = path.join(folder, 'MovieFrame00001.png');
      const third = path.join(folder, 'MovieFrame00002.png');

      yield* writeGrey({
        file: third,
        grey: 100,
        height: 2,
        width: 4,
      });

      const { result } = yield* runStage(['compare', 'sequence', folder]);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        asPrinted(
          ImagesUnlike.make({
            message: `${second} is 4 × 4 and ${third} is 4 × 2: only images of one size are compared, so capture both at one --resolution.`,
          }),
        ),
      );
    });
  });
});
