import { Array, Function, Option } from 'effect';

import { type PlanPoint, planPointText } from '#src/shared/model/plan-point.ts';
import type { Resolution } from '#src/shared/model/resolution.ts';

/**
 * A camera a capture places by hand for a close-up that no View frames: where it stands and the point it looks at and
 * focuses on, in the stage plan's metres, and its lens's focal length in millimetres.
 */
export interface CameraPlacement {
  readonly focalLength: number;
  readonly position: PlanPoint;
  readonly target: PlanPoint;
}

/**
 * What a capture records: its name, the resolution of its frame and, where given, how many seconds of frame times it
 * measures after the frame; where it is watched from (the View by its `EPerihelionView` name, the default the
 * map's `AudienceCamera`, or a camera placed by hand, which the frame is taken through whatever the View), the moment
 * of the Score it starts at, held there unless it plays on, and the screen percentage it renders at.
 */
export interface CaptureRequest {
  readonly camera: Option.Option<CameraPlacement>;
  readonly isPlaying: boolean;
  readonly name: string;
  readonly perfSeconds: Option.Option<number>;
  readonly resolution: Resolution;
  readonly screenPercentage: Option.Option<number>;
  readonly seconds: Option.Option<number>;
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
 * The switches that place the stage for a capture: its View, its moment and, for a moment that does not play on, the
 * pause that holds it there (`-PerihelionView=`, `-PerihelionTime=`, `-PerihelionPaused`), the screen percentage the
 * frame renders at, and the camera placed by hand.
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
    Option.map(request.seconds, (seconds) => {
      return `-PerihelionTime=${seconds}`;
    }),
    Option.as(held, '-PerihelionPaused'),
    Option.map(request.screenPercentage, (percentage) => {
      return `-ini:Engine:[ConsoleVariables]:r.ScreenPercentage=${percentage}`;
    }),
  ]);

  return Array.appendAll(stage, camera);
};

/**
 * The files a capture writes into the captures folder: its frame, the frame's record and, where frame times are
 * measured, their record.
 */
export const captureFiles = (request: CaptureRequest): readonly string[] => {
  const perf = Option.as(request.perfSeconds, `${request.name}.perf.json`);

  return Array.appendAll([`${request.name}.png`, `${request.name}.json`], Option.toArray(perf));
};
