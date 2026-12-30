import { Console, Effect, Option, Path, Schema } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { placementFlags } from '#src/app/cli/placement-flags.ts';
import { readFlag, textReader } from '#src/app/cli/schema-flag.ts';
import { takeOnStage } from '#src/app/cli/take-on-stage.ts';
import { frameFile } from '#src/features/captures/model/capture-file-names.ts';
import { type ConsoleSetting, requireDistinctSettings } from '#src/features/placement/model/console-setting.ts';
import type { Resolution } from '#src/features/placement/model/resolution.ts';
import { OPENING_SECOND } from '#src/features/placement/model/stage-opening.ts';
import { type CameraFlags, requireCameraPlacement, type StagePlacement } from '#src/features/placement/model/stage-placement.ts';
import { plannedPictures, SittingPlan } from '#src/features/sitting/model/sitting-plan.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';

/**
 * The flags of `sitting`: its plan, and what holds for every picture of it.
 */
interface SittingFlags extends CameraFlags {
  readonly plan: SittingPlan;
  readonly resolution: Resolution;
  readonly set: readonly ConsoleSetting[];
}

/**
 * Where a sitting's run starts, before its first picture: held in the Show, with what holds for every picture.
 */
const sittingPlacement = (camera: StagePlacement['camera'], settings: StagePlacement['settings']): StagePlacement => {
  return {
    areFlashesSoftened: false,
    camera,
    isPlaying: false,
    opening: Option.none(),
    seconds: Option.some(OPENING_SECOND),
    settings,
    viewName: Option.none(),
  };
};

/**
 * Takes the pictures of a plan in one run of the built stage, and prints the files written.
 */
const sitting = Effect.fn('sitting')(function* (flags: SittingFlags) {
  const path = yield* Path.Path;
  const { plan, resolution, set } = flags;
  const camera = yield* Effect.fromResult(requireCameraPlacement(flags));
  const settings = yield* Effect.fromResult(requireDistinctSettings(set));
  const pictures = plannedPictures(plan, camera);
  const { engine, stage } = yield* builtStage;

  yield* takeOnStage(engine, stage, {
    pictures,
    placement: sittingPlacement(camera, settings),
    resolution,
  });

  yield* Effect.forEach(
    pictures,
    ({ name }) => {
      return Console.log(`captured ${path.join(stage.captures, frameFile(name))}`);
    },
    {
      concurrency: 1,
      discard: true,
    },
  );
});

/**
 * `sitting`: takes many pictures in one run of the game, each of a stage that was sent its own requests.
 */
export const sittingCommand = Command.make(
  'sitting',
  {
    camera: placementFlags.camera,
    focalLength: placementFlags.focalLength,
    plan: readFlag(
      'plan',
      textReader(Primitive.FileText, Schema.fromJsonString(SittingPlan), {
        onExcessProperty: 'error',
      }),
    ).pipe(
      Flag.withMetavar('file'),
      Flag.withDescription(
        'The JSON file of the pictures, {"pictures": […]}, 50 at most, each with its name, view and seconds and, where wanted, zoom (1), frames to settle for (60), requests (bodies of calls to /remote/object/call, sent in order) and playedFrom, the second the Show plays into the picture from, up to 40 seconds before: a device that has fired burns on in a held Show',
      ),
    ),
    resolution: placementFlags.resolution,
    set: placementFlags.set,
    target: placementFlags.target,
  },
  sitting,
).pipe(Command.withDescription('Take the pictures of a plan in one run of the game, a minute each, into Saved/Agent/<name>.png with its record beside it, each of a stage that was sent the requests of its picture; fails where the stage refuses one'));
