import { between, SHOW_LENGTH } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Array, Duration, Function, Option, Result, Schema } from 'effect';

import { type ConsoleSetting, settingSwitch } from '#src/features/placement/model/console-setting.ts';
import { type OpeningPlacement, openingSwitches } from '#src/features/placement/model/opening-placement.ts';
import { CameraUnplaced } from '#src/features/placement/model/placement-failures.ts';
import { type PlanPoint, planPointText } from '#src/features/placement/model/plan-point.ts';

/**
 * A camera a run places by hand for a close-up that no View frames: where it stands and the point it looks at and
 * focuses on, in the stage plan's metres, and its lens's focal length in millimetres.
 */
interface CameraPlacement {
  readonly focalLength: number;
  readonly position: PlanPoint;
  readonly target: PlanPoint;
}

/**
 * What a command line gives of a camera placed by hand: where it
 * stands, the point it looks at and its focal length, each where given.
 */
export interface CameraFlags {
  readonly camera: Option.Option<PlanPoint>;
  readonly focalLength: Option.Option<number>;
  readonly target: Option.Option<PlanPoint>;
}

/**
 * The focal length of a camera placed by hand where the command line names
 * none, millimetres: a normal lens on the stage camera's Super 35 sensor.
 */
const DEFAULT_FOCAL_LENGTH = 50;

/**
 * The camera the flags place by hand, none where they place none. Fails with `CameraUnplaced` where a place comes
 * without its target, or a target or focal length without the place, which the stage would pass over in silence.
 */
export const requireCameraPlacement = ({ camera, focalLength, target }: CameraFlags): Result.Result<Option.Option<CameraPlacement>, CameraUnplaced> => {
  if (Option.isNone(camera) && Option.isNone(target) && Option.isNone(focalLength)) {
    return Result.succeedNone;
  }

  if (Option.isNone(camera) || Option.isNone(target)) {
    return Result.fail(
      CameraUnplaced.make({
        message: 'A camera placed by hand needs both --camera, where it stands, and --target, what it looks at.',
      }),
    );
  }

  return Result.succeedSome({
    focalLength: Option.getOrElse(focalLength, Function.constant(DEFAULT_FOCAL_LENGTH)),
    position: camera.value,
    target: target.value,
  });
};

/**
 * A moment a run of the game can start at, seconds: a stage starts with the built-in
 * Score and wraps a later one, so that a picture's record would name another than it shows.
 */
export const PlacedSeconds = Schema.Finite.check(between(0, Duration.toSeconds(SHOW_LENGTH)));

/**
 * Where a run of the game holds the stage: the place it is watched from (the View of the stage's
 * camera, `PerihelionCamera`, by its `EPerihelionView` name, `Floor` where none is given, or a camera
 * placed by hand, which the frame is taken through whatever the View), the moment of the Score or of
 * the Opening it starts at, held there unless it plays on, whether it softens the flashes, and the
 * console variables it sets for its run alone (the screen percentage it renders at among them).
 */
export interface StagePlacement {
  readonly areFlashesSoftened: boolean;
  readonly camera: Option.Option<CameraPlacement>;
  readonly isPlaying: boolean;
  readonly opening: Option.Option<OpeningPlacement>;
  readonly seconds: Option.Option<number>;
  readonly settings: readonly ConsoleSetting[];
  readonly viewName: Option.Option<string>;
}

/**
 * The switches that place a camera by hand: its place, its target and its focal
 * length (`-PerihelionCamera=`, `-PerihelionTarget=`, `-PerihelionFocalLength=`).
 */
const cameraSwitches = ({ focalLength, position, target }: CameraPlacement): readonly string[] => {
  return [`-PerihelionCamera=${planPointText(position)}`, `-PerihelionTarget=${planPointText(target)}`, `-PerihelionFocalLength=${focalLength}`];
};

/**
 * The switches that place the stage for a run: its View, its moment and, for a moment that does not
 * play on, the pause that holds it there (`-PerihelionView=`, `-PerihelionTime=` or the Opening's
 * {@link openingSwitches}, `-PerihelionPaused`), its flashes softened (`-PerihelionSoftFlashes`),
 * the console variables it sets in the order given, and the camera placed by hand.
 */
export const placementSwitches = ({ areFlashesSoftened, camera, isPlaying, opening, seconds, settings, viewName }: StagePlacement): readonly string[] => {
  const moment = Option.match(opening, {
    onNone: () => {
      return Option.toArray(
        Option.map(seconds, (second) => {
          return `-PerihelionTime=${second}`;
        }),
      );
    },
    onSome: openingSwitches,
  });

  const held = isPlaying || Array.isReadonlyArrayEmpty(moment) ? [] : ['-PerihelionPaused'];

  const placed = Option.match(camera, {
    onNone: Function.constant<readonly string[]>([]),
    onSome: cameraSwitches,
  });

  const watched = Option.map(viewName, (name) => {
    return `-PerihelionView=${name}`;
  });

  const softened = areFlashesSoftened ? ['-PerihelionSoftFlashes'] : [];

  return Array.flatten([Option.toArray(watched), moment, held, softened, Array.map(settings, settingSwitch), placed]);
};
