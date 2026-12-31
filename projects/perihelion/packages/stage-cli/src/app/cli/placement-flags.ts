import { between, LONGEST_SHOW, OpeningSeconds, ShowSeconds, StageView, UnrealView } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Array, Effect, Option, pipe, Schema } from 'effect';
import { Flag, Primitive } from 'effect/cli';

import { resolutionFlag } from '#src/app/cli/resolution-flag.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { wordFlag } from '#src/app/cli/word-flag.ts';
import { type ConsoleSetting, ConsoleSettingText, requireDistinctSettings, screenPercentageSetting } from '#src/features/placement/model/console-setting.ts';
import { LaunchArtistName, type OpeningFlags, requireOpeningPlacement } from '#src/features/placement/model/opening-placement.ts';
import { PlanPointText } from '#src/features/placement/model/plan-point.ts';
import { type CameraFlags, requireCameraPlacement, type StagePlacement } from '#src/features/placement/model/stage-placement.ts';

/**
 * What the flags that place a run of the game give: those of a camera
 * placed by hand, those of the moment it starts at, and the rest.
 */
export interface PlacementFlags extends CameraFlags, OpeningFlags {
  readonly playing: boolean;
  readonly screenPercentage: Option.Option<number>;
  readonly set: readonly ConsoleSetting[];
  readonly softFlashes: boolean;
  readonly view: Option.Option<StageView>;
}

/**
 * A focal length a cine lens on the stage camera's sensor has, millimetres: 4 to 1000.
 */
const FocalLength = Schema.Finite.check(between(4, 1000));

/**
 * A screen percentage the engine renders at: above 0, up to four times the resolution.
 */
const ScreenPercentage = Schema.Int.check(between(1, 400));

/**
 * A View by the name of its `EPerihelionView` enumerator, which the stage's command line takes.
 */
const unrealViewName = Schema.encodeEffect(UnrealView);

/**
 * The flags that place a run of the game, with the size of its window:
 * where it is watched from, when, and with which console variables.
 */
export const placementFlags = {
  artist: schemaFlag(Primitive.String, 'artist', LaunchArtistName).pipe(
    Flag.optional,
    Flag.withMetavar('name'),
    Flag.withDescription('Whose name the Opening shows on the LED wall; needs --opening. The Stage’s own name where none is given. Join a name that starts with a minus with =, as --artist=-M-'),
  ),
  camera: schemaFlag(Primitive.String, 'camera', PlanPointText).pipe(
    Flag.optional,
    Flag.withMetavar('X,Y,Z'),
    Flag.withDescription("Watch through a camera standing here, in the stage plan's metres (across, up, toward the audience), for a close-up no View frames; needs --target. Join a point that starts with a minus with =, as --camera=-7.6,2.1,2.8"),
  ),
  focalLength: schemaFlag(Primitive.Finite, 'focal-length', FocalLength).pipe(Flag.optional, Flag.withMetavar('millimetres'), Flag.withDescription('The focal length of the camera --camera places, 4 to 1000 mm; 50 where not given')),
  opening: schemaFlag(Primitive.Finite, 'opening', OpeningSeconds).pipe(
    Flag.optional,
    Flag.withMetavar('seconds'),
    Flag.withDescription('Start at this moment of the Opening, 0 to 26.25 seconds since it began, held there unless --playing, which plays on into the Show; not beside --time'),
  ),
  playing: Flag.Boolean('playing').pipe(Flag.withDefault(false), Flag.withDescription('Let the Score play on from --time or --opening instead of holding the moment')),
  resolution: resolutionFlag,
  screenPercentage: schemaFlag(Primitive.Int, 'screen-percentage', ScreenPercentage).pipe(Flag.optional, Flag.withDescription('Render at this percentage of the resolution, 1 to 400, as r.ScreenPercentage does')),
  set: schemaFlag(Primitive.String, 'set', ConsoleSettingText).pipe(
    Flag.atLeast(0),
    Flag.withMetavar('name=number'),
    Flag.withDescription(
      "Set a console variable of r., sg., fx., t. or Perihelion. to a number for this run alone, as r.Lumen.Reflections.Allow=0; repeat it for more. A capture's record names them under set_cvars. The engine passes over a name it does not know and a variable marked as a cheat",
    ),
  ),
  softFlashes: Flag.Boolean('soft-flashes').pipe(Flag.withDefault(false), Flag.withDescription('Soften the flashes to glows, as for a viewer sensitive to them, for this run alone')),
  target: schemaFlag(Primitive.String, 'target', PlanPointText).pipe(
    Flag.optional,
    Flag.withMetavar('X,Y,Z'),
    Flag.withDescription("The point the camera --camera places looks at and focuses on, in the stage plan's metres. Join a point that starts with a minus with =, as --target=-1,1.5,0.25"),
  ),
  time: schemaFlag(Primitive.Finite, 'time', ShowSeconds).pipe(Flag.optional, Flag.withMetavar('seconds'), Flag.withDescription(`Start the Score at this moment, 0 to ${LONGEST_SHOW} seconds and wrapped into its length, held there unless --playing`)),
  view: wordFlag('view', StageView.literals).pipe(Flag.optional, Flag.withDescription('The View the stage’s camera, PerihelionCamera, watches from (floor where none is given)')),
};

/**
 * Where the flags place a run of the game, from where, when and with which console variables
 * (the screen percentage first, then each `--set`): fails with `CameraUnplaced` where they
 * place half a camera, with `OpeningUnplaced` where they ask for a moment of the Opening in a
 * way it cannot be given, and with `CaptureSettingRepeated` where they set one variable twice.
 */
export const stagePlacement = Effect.fn('stagePlacement')(function* (flags: PlacementFlags) {
  const settings = pipe(flags.screenPercentage, Option.map(screenPercentageSetting), Option.toArray, Array.appendAll(flags.set));

  const placement: StagePlacement = {
    areFlashesSoftened: flags.softFlashes,
    camera: yield* Effect.fromResult(requireCameraPlacement(flags)),
    isPlaying: flags.playing,
    opening: yield* Effect.fromResult(requireOpeningPlacement(flags)),
    seconds: flags.time,
    settings: yield* Effect.fromResult(requireDistinctSettings(settings)),
    viewName: yield* Effect.transposeOption(Option.map(flags.view, unrealViewName)).pipe(Effect.orDie),
  };

  return placement;
});
