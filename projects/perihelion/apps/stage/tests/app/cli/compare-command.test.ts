import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { assertSuccess, deepStrictEqual } from '@effect/vitest/utils';
import { printedBy, readJson, temporaryDirectory } from '@microeinhundert/test-kit';
import { png } from '@microeinhundert/test-kit/images';
import { Array, Effect, FileSystem, Path, pipe, Record, String } from 'effect';
import sharp from 'sharp';

import { compareCommand } from '#src/app/cli/compare-command.ts';
import { NothingPaired, SideBySideFailed } from '#src/features/comparison/model/comparison-failures.ts';
import { asPrinted, runsOf } from '#tests/helpers/command-runs.ts';
import { inStage } from '#tests/helpers/stage-fixtures.ts';

/**
 * The `compare` command line, run on the given arguments.
 */
const compare = runsOf(compareCommand);

/**
 * How the failure of a shot whose frames cannot be set side by side begins, before sharp's own text.
 */
const NOT_SIDE_BY_SIDE = 'The frames of solo_5s could not be set side by side: ';

/**
 * What the failure of a comparison that pairs no frame says, whichever side is missing.
 */
const NOTHING_PAIRED = 'No reference frame in Saved/Reference/frames/ has an Unreal capture of the same name in Saved/Agent/: capture the reference with `stage reference capture` and the same shots in Unreal with `stage capture --name <view>_<seconds>s`.';

/**
 * A light grey reference frame of 160x90 pixels.
 */
const REFERENCE_FRAME = png({
  color: 200,
  height: 90,
  width: 160,
});

/**
 * A dark grey Unreal capture at half the reference frame's size.
 */
const UNREAL_FRAME = png({
  color: 40,
  height: 45,
  width: 80,
});

/**
 * A stand-in stage project with the given PNGs written below it.
 */
const stageWith = Effect.fnUntraced(function* (frames: { readonly [File in string]: Uint8Array }) {
  const fileSystem = yield* FileSystem.FileSystem;
  const path = yield* Path.Path;

  const root = yield* temporaryDirectory({
    'Perihelion.uproject': {
      FileVersion: 3,
    },
  });

  yield* Effect.forEach(
    Record.toEntries(frames),
    ([file, bytes]) => {
      return Effect.gen(function* () {
        yield* fileSystem.makeDirectory(path.dirname(path.join(root, file)), {
          recursive: true,
        });
        yield* fileSystem.writeFile(path.join(root, file), bytes);
      });
    },
    {
      concurrency: 1,
      discard: true,
    },
  );

  return root;
});

/**
 * The grey level of a pixel of a PNG on a file.
 */
const greyAt = Effect.fnUntraced(function* (file: string, left: number, top: number) {
  const raw = yield* Effect.promise(() => {
    return sharp(file)
      .extract({
        height: 1,
        left,
        top,
        width: 1,
      })
      .removeAlpha()
      .raw()
      .toBuffer();
  });

  return raw[0];
});

// A test console per case, so each reads only what its own run printed.
layer(NodeServices.layer, {
  buildPerTest: true,
})('Compare command', (it) => {
  it.effect('frames sets each reference frame beside the Unreal capture of the same shot, scaled to its size, and lists the pairs', () => {
    return Effect.gen(function* () {
      const path = yield* Path.Path;

      const project = yield* stageWith({
        'Saved/Agent/front.png': UNREAL_FRAME,
        'Saved/Agent/hall_2.109375s.png': UNREAL_FRAME,
        'Saved/Reference/frames/floor_2.109375s.png': REFERENCE_FRAME,
        'Saved/Reference/frames/hall_2.109375s.png': REFERENCE_FRAME,
      });

      const { logLines, value } = yield* printedBy(compare(['frames']).pipe(inStage(project), Effect.result));
      const comparison = path.join(project, 'Saved/Comparison/frames/hall_2.109375s.png');

      const metadata = yield* Effect.promise(() => {
        return sharp(comparison).metadata();
      });

      // The bottom right pixel of the reference half, of the divider and of the scaled capture.
      const greys = yield* Effect.all([greyAt(comparison, 159, 89), greyAt(comparison, 161, 89), greyAt(comparison, 323, 89)], {
        concurrency: 1,
      });

      assertSuccess(value, undefined);
      assert.deepStrictEqual([metadata.width, metadata.height], [324, 90]);
      assert.deepStrictEqual(greys, [200, 51, 40]);

      const manifest = yield* readJson(project, 'Saved/Comparison/manifest.json');

      assert.deepStrictEqual(manifest, {
        paired: ['hall_2.109375s'],
        unpaired: ['floor_2.109375s'],
      });
      assert.deepStrictEqual(logLines, [`compared ${comparison}`, 'no Unreal capture yet in Saved/Agent/ for 1 shot: floor_2.109375s', `recorded ${path.join(project, 'Saved/Comparison/manifest.json')}`]);
    });
  });

  it.effect('frames fails with NothingPaired where no reference frame has an Unreal capture', () => {
    return Effect.gen(function* () {
      const project = yield* stageWith({
        'Saved/Agent/front.png': UNREAL_FRAME,
        'Saved/Reference/frames/hall_2.109375s.png': REFERENCE_FRAME,
      });

      const failure = yield* compare(['frames']).pipe(inStage(project), Effect.flip);

      deepStrictEqual(
        failure,
        asPrinted(
          NothingPaired.make({
            message: NOTHING_PAIRED,
          }),
        ),
      );
    });
  });

  it.effect('frames fails with NothingPaired where neither side has captured anything yet', () => {
    return Effect.gen(function* () {
      const project = yield* stageWith({});
      const failure = yield* compare(['frames']).pipe(inStage(project), Effect.flip);

      deepStrictEqual(
        failure,
        asPrinted(
          NothingPaired.make({
            message: NOTHING_PAIRED,
          }),
        ),
      );
    });
  });

  it.effect('frames counts the reference frames without an Unreal capture, and lists none where every one has one', () => {
    return Effect.gen(function* () {
      const some = yield* stageWith({
        'Saved/Agent/booth_5s.png': UNREAL_FRAME,
        'Saved/Reference/frames/booth_5s.png': REFERENCE_FRAME,
        'Saved/Reference/frames/crane_5s.png': REFERENCE_FRAME,
        'Saved/Reference/frames/hall_5s.png': REFERENCE_FRAME,
      });

      const every = yield* stageWith({
        'Saved/Agent/booth_5s.png': UNREAL_FRAME,
        'Saved/Reference/frames/booth_5s.png': REFERENCE_FRAME,
      });

      const someRun = yield* printedBy(compare(['frames']).pipe(inStage(some)));
      const everyRun = yield* printedBy(compare(['frames']).pipe(inStage(every)));

      assert.include(someRun.logLines, 'no Unreal capture yet in Saved/Agent/ for 2 shots: crane_5s, hall_5s');
      assert.strictEqual(Array.length(everyRun.logLines), 2);
    });
  });

  it.effect('frames fails with SideBySideFailed, naming the shot, where a frame is no image', () => {
    return Effect.gen(function* () {
      const project = yield* stageWith({
        'Saved/Agent/solo_5s.png': UNREAL_FRAME,
        'Saved/Reference/frames/solo_5s.png': new TextEncoder().encode('not a PNG'),
      });

      const failure = yield* compare(['frames']).pipe(inStage(project), Effect.flip);

      const said = pipe(failure.message, String.slice(NOT_SIDE_BY_SIDE.length));

      deepStrictEqual(
        failure,
        asPrinted(
          SideBySideFailed.make({
            message: String.concat(NOT_SIDE_BY_SIDE, said),
          }),
        ),
      );

      // sharp words what follows the colon; the test holds one piece of it.
      assert.include(said, 'unsupported image format');
    });
  });
});
