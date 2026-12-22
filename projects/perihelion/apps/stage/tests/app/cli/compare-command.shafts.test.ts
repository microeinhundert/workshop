import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { temporaryDirectory } from '@microeinhundert/test-kit';
import { Array, Effect, Path, Schema } from 'effect';
import { TestConsole } from 'effect/testing';

import { ImagesUnlike, OpenShaftDark, ShaftsDark } from '#src/features/comparison/model/comparison-failures.ts';
import { writeGrey, writeGreyRows } from '#tests/helpers/grey-images.ts';
import { runStage } from '#tests/helpers/stage-runs.ts';

/**
 * Reads the JSON `compare shafts` printed.
 */
const decodeReport = Schema.decodeEffect(Schema.fromJsonString(Schema.JsonObject));

/**
 * A picture's name and the grey of each of its nine rows of pixels, from the top down to where the beam leaves the
 * lens.
 */
interface Picture {
  readonly name: string;
  readonly rows: readonly number[];
}

/**
 * Nine rows of one grey.
 */
const even = (grey: number) => {
  return Array.replicate(grey, 9);
};

/**
 * The path a picture of the folder is written to.
 */
const written = Effect.fnUntraced(function* (folder: string, { name, rows }: Picture) {
  const path = yield* Path.Path;
  const file = path.join(folder, `${name}.png`);

  yield* writeGreyRows({
    file,
    rows,
  });

  return file;
});

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Compare shafts command', (it) => {
  it.effect('compare shafts prints, as JSON, how bright the shaft through each image is against the open one, from the top of the picture to its foot', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();

      const open = yield* written(folder, {
        name: 'open',
        rows: [40, 80, 80, 80, 80, 80, 80, 80, 160],
      });

      const gobo = yield* written(folder, {
        name: 'gobo',
        rows: [10, 40, 40, 40, 40, 40, 40, 20, 80],
      });

      const { lines, result } = yield* runStage(['compare', 'shafts', open, gobo]);
      const printed = yield* TestConsole.logLines;
      const report = yield* decodeReport(Array.join(Array.map(printed, globalThis.String), '\n'));

      assertSuccess(result, undefined);
      assert.deepStrictEqual(lines, []);
      assert.deepStrictEqual(report, {
        open: [40, 80, 80, 80, 80, 80, 80, 80, 160],
        shafts: [
          {
            file: gobo,
            least: 0.25,
            shares: [0.25, 0.5, 0.5, 0.5, 0.5, 0.5, 0.5, 0.25, 0.5],
          },
        ],
      });
    });
  });

  it.effect('compare shafts fails with ShaftsDark, naming the darkest place of each shaft the haze does not show there, after printing them all', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();

      const open = yield* written(folder, {
        name: 'open',
        rows: even(80),
      });

      const black = yield* written(folder, {
        name: 'black',
        rows: even(0),
      });

      const iris = yield* written(folder, {
        name: 'iris',
        rows: even(40),
      });

      // Bright up the beam and dark where it leaves the lens: the shares of #2530's red capture.
      const gap = yield* written(folder, {
        name: 'gap',
        rows: [56, 56, 56, 56, 56, 52, 40, 20, 7],
      });

      const { result } = yield* runStage(['compare', 'shafts', open, black, iris, gap]);
      const printed = yield* TestConsole.logLines;
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.include(Array.join(Array.map(printed, globalThis.String), '\n'), iris);
      deepStrictEqual(
        failure,
        ShaftsDark.make({
          message: `2 shafts go dark along the beam against the open one in ${open}: ${black} (0 % as bright in place 1 of 9 from the top, where at least 5 % should show) and ${gap} (8.8 % as bright in place 9 of 9 from the top, where at least 35 % should show). A head's image takes the same share of its beam's light at every distance.`,
        }),
      );
    });
  });

  it.effect('compare shafts fails with OpenShaftDark where the open picture shows no shaft to measure against in one of its places', () => {
    return Effect.gen(function* () {
      const folder = yield* temporaryDirectory();

      const open = yield* written(folder, {
        name: 'open',
        rows: [80, 80, 1, 80, 80, 80, 80, 80, 80],
      });

      const { result } = yield* runStage(['compare', 'shafts', open, open]);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      deepStrictEqual(
        failure,
        OpenShaftDark.make({
          message: `${open} is 1/255 bright in place 3 of 9 from the top: an open shaft is at least 5/255 all along the middle of the picture, so place the camera beside a lit head's beam, before a dark part of the hall.`,
        }),
      );
    });
  });

  it.effect('compare shafts fails with ImagesUnlike where a picture is of another size than the open one', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;
      const folder = yield* temporaryDirectory();
      const gobo = path.join(folder, 'gobo.png');

      const open = yield* written(folder, {
        name: 'open',
        rows: even(80),
      });

      yield* writeGrey({
        file: gobo,
        grey: 80,
        height: 3,
        width: 9,
      });

      const { result } = yield* runStage(['compare', 'shafts', open, gobo]);
      const failure = yield* Effect.flip(Effect.fromResult(result));

      assert.instanceOf(failure, ImagesUnlike);
    });
  });
});
