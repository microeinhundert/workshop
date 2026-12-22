import { Array, Function, Option, Result } from 'effect';

import { CameraUnplaced } from '#src/shared/model/capture-failures.ts';
import { type FrameSequence, playedInFrom, sequenceSwitches } from '#src/shared/model/capture-sequence.ts';
import { type ConsoleSetting, settingSwitch } from '#src/shared/model/console-setting.ts';
import { type PlanPoint, planPointText } from '#src/shared/model/plan-point.ts';
import type { Resolution } from '#src/shared/model/resolution.ts';

/**
 * A camera a capture places by hand for a close-up that no View frames: where it stands and the point it looks at and
 * focuses on, in the stage plan's metres, and its lens's focal length in millimetres.
 */
interface CameraPlacement {
  readonly focalLength: number;
  readonly position: PlanPoint;
  readonly target: PlanPoint;
}

/**
 * What a command line gives of a camera placed by hand: where it stands, the point it looks at and its focal length,
 * each where given.
 */
export interface CameraFlags {
  readonly camera: Option.Option<PlanPoint>;
  readonly focalLength: Option.Option<number>;
  readonly target: Option.Option<PlanPoint>;
}

/**
 * The focal length of a camera placed by hand where the capture names none, millimetres: a normal lens on the stage
 * camera's Super 35 sensor.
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
 * What a capture records: its name, the resolution of its frame and, where given, how many seconds of frame times it
 * measures after the frame; where it is watched from (the View of the stage's camera, `PerihelionCamera`, by its
 * `EPerihelionView` name, `Floor` where none is given, or a camera placed by hand, which the frame is taken through
 * whatever the View), the moment of the Score it starts at, held there unless it plays on, the console variables it
 * sets for its run alone (the screen percentage it renders at among them), how many frames the image settles for before
 * it is written, which quiets the temporal history the more there are, and, where given, the sequence of frames it
 * writes beside the settled one.
 */
export interface CaptureRequest {
  readonly camera: Option.Option<CameraPlacement>;
  readonly frames: number;
  readonly isPlaying: boolean;
  readonly name: string;
  readonly perfSeconds: Option.Option<number>;
  readonly resolution: Resolution;
  readonly seconds: Option.Option<number>;
  readonly sequence: Option.Option<FrameSequence>;
  readonly settings: readonly ConsoleSetting[];
  readonly viewName: Option.Option<string>;
}

/**
 * The switches that place a camera by hand: its place, its target and its focal length (`-PerihelionCamera=`,
 * `-PerihelionTarget=`, `-PerihelionFocalLength=`).
 */
const cameraSwitches = ({ focalLength, position, target }: CameraPlacement): readonly string[] => {
  return [`-PerihelionCamera=${planPointText(position)}`, `-PerihelionTarget=${planPointText(target)}`, `-PerihelionFocalLength=${focalLength}`];
};

/**
 * The moment of the Score a capture's run starts at, none where it names none: the moment asked, but for a sequence
 * that plays on, which starts earlier, so that its first frame shows the moment asked, the start of the Score where
 * none is.
 */
const startOf = ({ frames, isPlaying, seconds, sequence }: CaptureRequest) => {
  if (!isPlaying || Option.isNone(sequence)) {
    return seconds;
  }

  return Option.some(playedInFrom(Option.getOrElse(seconds, Function.constant(0)), frames, sequence.value));
};

/**
 * The switches that place the stage for a capture: its View, its moment and, for a moment that does not play on, the
 * pause that holds it there (`-PerihelionView=`, `-PerihelionTime=`, `-PerihelionPaused`), the console variables it
 * sets in the order given, and the camera placed by hand.
 */
export const placementSwitches = (request: CaptureRequest): readonly string[] => {
  const held = Option.filter(request.seconds, Function.constant(!request.isPlaying));

  const camera = Option.match(request.camera, {
    onNone: Function.constant<readonly string[]>([]),
    onSome: cameraSwitches,
  });

  const stage = Array.getSomes([
    Option.map(request.viewName, (viewName) => {
      return `-PerihelionView=${viewName}`;
    }),
    Option.map(startOf(request), (seconds) => {
      return `-PerihelionTime=${seconds}`;
    }),
    Option.as(held, '-PerihelionPaused'),
  ]);

  return Array.flatten([stage, Array.map(request.settings, settingSwitch), camera]);
};

/**
 * The switches of the capture itself: one frame settled for the frames asked (`-AgentCaptureFrames=`) and, where asked,
 * the frame times after it (`-AgentPerf=`), then the end of the run; or, for a sequence, those that write its frames
 * into the captures folder too ({@link sequenceSwitches}).
 */
export const captureSwitches = (request: CaptureRequest, captures: string): readonly string[] => {
  const { frames, isPlaying, name, perfSeconds, sequence } = request;

  if (Option.isSome(sequence)) {
    return sequenceSwitches(
      {
        captures,
        isPlaying,
        name,
        settleFrames: frames,
      },
      sequence.value,
    );
  }

  const perf = Option.map(perfSeconds, (seconds) => {
    return `-AgentPerf=${seconds}`;
  });

  return [`-AgentCapture=${name}`, `-AgentCaptureFrames=${frames}`, ...Option.toArray(perf), '-AgentCaptureExit'];
};

/**
 * The files a capture writes into the captures folder: its frame, the frame's record and, where frame times are
 * measured, their record.
 */
export const captureFiles = (request: CaptureRequest): readonly string[] => {
  const perf = Option.as(request.perfSeconds, `${request.name}.perf.json`);

  return Array.appendAll([`${request.name}.png`, `${request.name}.json`], Option.toArray(perf));
};
