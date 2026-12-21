import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess } from '@effect/vitest/utils';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, Path, Schema } from 'effect';
import { TestConsole } from 'effect/testing';
import sharp from 'sharp';

import { ImagesUnlike, ImageUnreadable } from '#src/features/comparison/model/comparison-failures.ts';
import { ImageDifference } from '#src/features/comparison/model/image-difference.ts';
import { runStage } from '#tests/helpers/stage-runs.ts';

/**
 * A PNG to write: its file, its size and the one grey of all its pixels.
 */
interface GreyImage {
  readonly file: string;
  readonly grey: number;
  readonly height: number;
  readonly width: number;
}

/**
 * Writes a PNG of the given size whose pixels are all of one grey.
 */
const writeGrey = Effect.fnUntraced(function* ({ file, grey, height, width }: GreyImage) {
  yield* Effect.promise(() => {
    return sharp(Uint8Array.from(Array.replicate(grey, width * height * 3)), {
      raw: {
        channels: 3,
        height,
        width,
      },
    })
      .png()
      .toFile(file);
  });
});

/**
 * Reads what `compare images` printed as the report it is.
 */
const decodeReport = Schema.decodeUnknownEffect(Schema.fromJsonString(ImageDifference));

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Compare images command', (it) => {
  it.effect('compare images prints, as JSON, the mean difference in 255ths, the share of pixels over the threshold and each region of the grid, with nothing installed beside the workspace', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const folder = yield* temporaryDirectory();
      const first = path.join(folder, 'first.png');
      const second = path.join(folder, 'second.png');

      yield* writeGrey({
        file: first,
        grey: 100,
        height: 4,
        width: 4,
      });
      yield* writeGrey({
        file: second,
        grey: 103,
        height: 4,
        width: 4,
      });

      const { lines, result } = yield* runStage(['compare', 'images', first, second, '--threshold', '2', '--grid', '2']);
      const printed = yield* TestConsole.logLines;
      const report = yield* decodeReport(Array.join(Array.map(printed, globalThis.String), '\n'));

      assertSuccess(result, undefined);
      assert.deepStrictEqual(lines, []);
      assert.deepStrictEqual(
        {
          grid: report.grid,
          height: report.height,
          mean: report.mean,
          over: report.over,
          regions: report.regions.length,
          threshold: report.threshold,
          width: report.width,
        },
        {
          grid: 2,
          height: 4,
          mean: 3,
          over: 1,
          regions: 4,
          threshold: 2,
          width: 4,
        },
      );
    });
  });

  it.effect('compare images fails with ImagesUnlike, naming both sizes, where the images are not of one size', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const folder = yield* temporaryDirectory();
      const first = path.join(folder, 'first.png');
      const second = path.join(folder, 'second.png');

      yield* writeGrey({
        file: first,
        grey: 100,
        height: 4,
        width: 4,
      });
      yield* writeGrey({
        file: second,
        grey: 100,
        height: 2,
        width: 4,
      });

      const { result } = yield* runStage(['compare', 'images', first, second]);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.instanceOf(failure, ImagesUnlike);
      assert.strictEqual(failure.message, `${first} is 4 × 4 and ${second} is 4 × 2: only images of one size are compared, so capture both at one --resolution.`);
    });
  });

  it.effect('compare images fails with ImageUnreadable, naming the file, where it is no image', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const folder = yield* temporaryDirectory({
        'notes.png': 'not a picture',
      });

      const first = path.join(folder, 'first.png');
      const notes = path.join(folder, 'notes.png');

      yield* writeGrey({
        file: first,
        grey: 100,
        height: 4,
        width: 4,
      });

      const { result } = yield* runStage(['compare', 'images', first, notes]);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.instanceOf(failure, ImageUnreadable);
      assert.include(failure.message, `${notes} could not be read as an image: `);
    });
  });
});
