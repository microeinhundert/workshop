import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, Path, Schema } from 'effect';
import { TestConsole } from 'effect/testing';

import { ImagesUnlike, ImageUnreadable, OpenShaftDark, OpenShaftOffCentre, ShaftBrighterThanOpen, ShaftsDark } from '#src/features/comparison/model/comparison-failures.ts';
import { ShaftReport } from '#src/features/comparison/model/shaft-brightness.ts';
import { writeGrey, writeGreyShaft } from '#tests/helpers/grey-images.ts';
import { runStage } from '#tests/helpers/stage-runs.ts';

/**
 * What the run printed on standard output, as one text.
 */
const printed = Effect.map(TestConsole.logLines, (lines) => {
  return Array.join(Array.map(lines, globalThis.String), '\n');
});

/**
 * The JSON the run printed, whatever its fields.
 */
const printedJson = Effect.flatMap(printed, Schema.decodeEffect(Schema.fromJsonString(Schema.JsonObject)));

/**
 * The report the run printed.
 */
const printedReport = Effect.flatMap(printed, Schema.decodeEffect(Schema.fromJsonString(ShaftReport)));

/**
 * Nine rows of one grey.
 */
const even = (grey: number) => {
  return Array.replicate(grey, 9);
};

/**
 * The path of a picture of a shaft in its middle column before a black hall, of the grey given in each of its nine
 * rows of pixels from the top.
 */
const written = Effect.fnUntraced(function* (folder: string, name: string, rows: readonly number[]) {
  const path = yield* Path.Path;
  const file = path.join(folder, name);

  yield* writeGreyShaft({
    file,
    rows,
  });

  return file;
});

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Compare shafts command', (it) => {
  it.effect('compare shafts prints, as JSON, the size of the pictures, the open shaft and, for each other, its shares from the top to the foot with the verdict on it', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const open = yield* written(folder, 'open.png', [40, 80, 80, 80, 80, 80, 80, 80, 160]);
      const gobo = yield* written(folder, 'gobo.png', [14, 40, 40, 40, 40, 40, 40, 28, 80]);

      const { lines, result } = yield* runStage(['compare', 'shafts', open, gobo]);
      const report = yield* printedJson;

      assertSuccess(result, undefined);
      assert.deepStrictEqual(lines, []);
      assert.deepStrictEqual(report, {
        height: 9,
        open: {
          file: 'open.png',
          light: [40, 80, 80, 80, 80, 80, 80, 80, 160],
        },
        shafts: [
          {
            darkest: 1,
            file: 'gobo.png',
            isShown: true,
            least: 0.315,
            shares: [0.35, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.35, 0.5],
          },
        ],
        width: 9,
      });
    });
  });

  it.effect('compare shafts fails with ShaftsDark where a shaft goes dark, once it has printed the verdict on every one', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const open = yield* written(folder, 'open.png', even(80));
      const gobo = yield* written(folder, 'gobo.png', even(40));
      // Bright up the beam and dark where it leaves the lens.
      const gap = yield* written(folder, 'gap.png', [56, 56, 56, 56, 56, 52, 40, 20, 7]);

      const { result } = yield* runStage(['compare', 'shafts', open, gobo, gap]);
      const { shafts } = yield* printedReport;
      const failure = yield* Effect.flip(Effect.fromResult(result));

      const verdicts = Array.map(shafts, ({ file, isShown }) => {
        return [file, isShown];
      });

      assert.deepStrictEqual(verdicts, [
        ['gobo.png', true],
        ['gap.png', false],
      ]);
      deepStrictEqual(
        failure,
        ShaftsDark.make({
          message: "1 shaft goes dark along the beam against the open one in open.png: gap.png (8.75 % as bright in place 9 of 9 from the top, where at least 44.1 % should show). A head's image takes the same share of its beam's light at every distance.",
        }),
      );
    });
  });

  it.effect('compare shafts fails with OpenShaftDark, and prints nothing, where the first picture shows no light in its middle', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const dark = yield* written(folder, 'dark.png', even(1));
      const bright = yield* written(folder, 'bright.png', even(80));

      const { result } = yield* runStage(['compare', 'shafts', dark, bright]);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.instanceOf(failure, OpenShaftDark);
      assert.include(failure.message, 'dark.png');

      const text = yield* printed;
      assert.strictEqual(text, '');
    });
  });

  it.effect('compare shafts fails with OpenShaftOffCentre where the first picture is nearly as bright beside its middle as in it', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const folder = yield* temporaryDirectory();
      const hall = path.join(folder, 'hall.png');
      const shaft = yield* written(folder, 'shaft.png', even(80));

      // A hall lit toward its right: its middle shows light above the median of the rest, and yet no shaft.
      yield* writeGreyShaft({
        beside: [0, 0, 0, 0, 0, 70, 70, 70],
        file: hall,
        rows: even(80),
      });

      const { result } = yield* runStage(['compare', 'shafts', hall, shaft]);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.instanceOf(failure, OpenShaftOffCentre);
      assert.include(failure.message, 'hall.png');
    });
  });

  it.effect('compare shafts fails with ShaftBrighterThanOpen, and prints nothing, where the open picture is given last', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const open = yield* written(folder, 'open.png', even(80));
      const gobo = yield* written(folder, 'gobo.png', even(40));

      const { result } = yield* runStage(['compare', 'shafts', gobo, open]);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.instanceOf(failure, ShaftBrighterThanOpen);

      const text = yield* printed;
      assert.strictEqual(text, '');
    });
  });

  it.effect('compare shafts names two pictures of one file name by their paths, and any other by its name', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();
      const other = yield* temporaryDirectory();
      const open = yield* written(folder, 'shafts.png', even(80));
      const prism = yield* written(other, 'shafts.png', even(40));
      const gobo = yield* written(folder, 'gobo.png', even(40));

      yield* runStage(['compare', 'shafts', open, prism, gobo]);
      const report = yield* printedReport;

      assert.strictEqual(report.open.file, open);
      assert.strictEqual(report.shafts[0]?.file, prism);
      assert.strictEqual(report.shafts[1]?.file, 'gobo.png');
    });
  });

  it.effect('compare shafts fails with ImagesUnlike, naming both files, where a picture is of another size than the open one', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const folder = yield* temporaryDirectory();
      const open = yield* written(folder, 'open.png', even(80));
      const small = path.join(folder, 'small.png');

      yield* writeGrey({
        file: small,
        grey: 80,
        height: 3,
        width: 9,
      });

      const { result } = yield* runStage(['compare', 'shafts', open, small]);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.instanceOf(failure, ImagesUnlike);
      assert.include(failure.message, 'open.png is 9 × 9 and small.png is 9 × 3: ');
    });
  });

  it.effect('compare shafts fails with ImageUnreadable, naming the file, where a picture is no image, the open one or another', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const folder = yield* temporaryDirectory({
        'notes.png': 'not a picture',
      });

      const open = yield* written(folder, 'open.png', even(80));
      const notes = path.join(folder, 'notes.png');

      const throughImage = yield* runStage(['compare', 'shafts', open, notes]);
      const asOpen = yield* runStage(['compare', 'shafts', notes, open]);
      const imageFailure = yield* Effect.flip(Effect.fromResult(throughImage.result));
      const openFailure = yield* Effect.flip(Effect.fromResult(asOpen.result));

      assert.instanceOf(imageFailure, ImageUnreadable);
      assert.match(imageFailure.message, /^notes\.png could not be read as an image: /u);
      deepStrictEqual(openFailure, imageFailure);
    });
  });
});
