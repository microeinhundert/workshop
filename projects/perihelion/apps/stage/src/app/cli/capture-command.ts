import { ShowSeconds, StageView, UnrealView } from '@microeinhundert/perihelion-remote-control';
import { Console, Effect, Function, Option, Path, Schema } from 'effect';
import { Command, Flag } from 'effect/cli';

import { resolutionFlag } from '#src/app/cli/resolution-flag.ts';
import { clearCaptureFiles, verifyCaptureFiles } from '#src/shared/api/capture-files.ts';
import { runEngine } from '#src/shared/api/engine-process.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';
import { CaptureName, DEFAULT_CAPTURE_NAME } from '#src/shared/model/capture-name.ts';
import { type CameraPlacement, captureFiles, type CaptureRequest } from '#src/shared/model/capture-request.ts';
import { captureRun } from '#src/shared/model/engine-runs.ts';
import { type PlanPoint, PlanPointText } from '#src/shared/model/plan-point.ts';
import type { Resolution } from '#src/shared/model/resolution.ts';
import { CameraUnplaced } from '#src/shared/model/stage-failures.ts';

/**
 * The flags of `capture`.
 */
interface CaptureFlags {
  readonly camera: Option.Option<PlanPoint>;
  readonly focalLength: Option.Option<number>;
  readonly name: string;
  readonly perf: Option.Option<number>;
  readonly playing: boolean;
  readonly resolution: Resolution;
  readonly screenPercentage: Option.Option<number>;
  readonly target: Option.Option<PlanPoint>;
  readonly time: Option.Option<number>;
  readonly view: Option.Option<StageView>;
}

/**
 * The focal length of a camera placed by hand where the capture names none, millimetres: a normal lens on the stage
 * camera's Super 35 sensor.
 */
const DEFAULT_FOCAL_LENGTH = 50;

/**
 * A focal length a cine lens on the stage camera's sensor has, millimetres: 4 to 1000.
 */
const FocalLength = Schema.Finite.check(
  Schema.isBetween({
    maximum: 1000,
    minimum: 4,
  }),
);

/**
 * The camera the flags place by hand, none where they place none: fails with `CameraUnplaced` where a place comes
 * without its target, or a target or focal length without the place.
 */
const cameraPlacement = Effect.fn('cameraPlacement')(function* (flags: CaptureFlags) {
  if (Option.isNone(flags.camera) && Option.isNone(flags.target) && Option.isNone(flags.focalLength)) {
    return Option.none<CameraPlacement>();
  }

  if (Option.isNone(flags.camera) || Option.isNone(flags.target)) {
    return yield* CameraUnplaced.make({
      message: 'A camera placed by hand needs both --camera, where it stands, and --target, what it looks at.',
    });
  }

  return Option.some<CameraPlacement>({
    focalLength: Option.getOrElse(flags.focalLength, Function.constant(DEFAULT_FOCAL_LENGTH)),
    position: flags.camera.value,
    target: flags.target.value,
  });
});

/**
 * A View by the name of its `EPerihelionView` enumerator, which the stage's command line takes.
 */
const unrealViewName = Schema.encodeEffect(UnrealView);

/**
 * A screen percentage the engine renders at: above 0, up to four times the resolution.
 */
const ScreenPercentage = Schema.Int.check(
  Schema.isBetween({
    maximum: 400,
    minimum: 1,
  }),
);

/**
 * What the flags ask a capture to record, from where and when: fails with `CameraUnplaced` where they place half a
 * camera.
 */
const captureRequest = Effect.fn('captureRequest')(function* (flags: CaptureFlags) {
  const request: CaptureRequest = {
    camera: yield* cameraPlacement(flags),
    isPlaying: flags.playing,
    name: flags.name,
    perfSeconds: flags.perf,
    resolution: flags.resolution,
    screenPercentage: flags.screenPercentage,
    seconds: flags.time,
    viewName: yield* Effect.transposeOption(Option.map(flags.view, unrealViewName)).pipe(Effect.orDie),
  };

  return request;
});

/**
 * Captures one settled frame of the built stage and, where asked, its frame times, and prints the files written once
 * every one is there.
 */
const capture = Effect.fn('capture')(function* (flags: CaptureFlags) {
  const path = yield* Path.Path;
  const request = yield* captureRequest(flags);
  const { engine, stage } = yield* builtStage;
  const files = captureFiles(request);

  yield* clearCaptureFiles(stage.captures, files);
  yield* runEngine(captureRun(engine, stage, request));
  yield* verifyCaptureFiles(stage.captures, files);
  yield* Console.log(`captured ${path.join(stage.captures, `${flags.name}.png`)}`);

  if (Option.isSome(flags.perf)) {
    yield* Console.log(`measured ${path.join(stage.captures, `${flags.name}.perf.json`)}`);
  }
});

/**
 * `capture`: captures one settled frame of the game and, where asked, its frame times.
 */
export const captureCommand = Command.make(
  'capture',
  {
    camera: Flag.String('camera').pipe(
      Flag.withSchema(PlanPointText),
      Flag.optional,
      Flag.withMetavar('X,Y,Z'),
      Flag.withDescription("Take the frame through a camera standing here, in the stage plan's metres (across, up, toward the audience), for a close-up no View frames; needs --target. Join a point that starts with a minus with =, as --camera=-7.6,2.1,2.8"),
    ),
    focalLength: Flag.Finite('focal-length').pipe(Flag.withSchema(FocalLength), Flag.optional, Flag.withMetavar('millimetres'), Flag.withDescription('The focal length of the camera --camera places, 4 to 1000 mm; 50 where not given')),
    name: Flag.String('name').pipe(Flag.withSchema(CaptureName), Flag.withDefault(DEFAULT_CAPTURE_NAME), Flag.withDescription('The name the files are written under, in Saved/Agent/: letters, digits, _, . and -')),
    perf: Flag.Int('perf').pipe(Flag.withSchema(Schema.Int.check(Schema.isGreaterThan(0))), Flag.optional, Flag.withDescription('Also record this many seconds of frame, game, render and GPU times after the frame')),
    playing: Flag.Boolean('playing').pipe(Flag.withDefault(false), Flag.withDescription('Let the Score play on from --time instead of holding the moment')),
    resolution: resolutionFlag,
    screenPercentage: Flag.Int('screen-percentage').pipe(Flag.withSchema(ScreenPercentage), Flag.optional, Flag.withDescription('Render at this percentage of the resolution, 1 to 400, as r.ScreenPercentage does')),
    target: Flag.String('target').pipe(Flag.withSchema(PlanPointText), Flag.optional, Flag.withMetavar('X,Y,Z'), Flag.withDescription("The point the camera --camera places looks at and focuses on, in the stage plan's metres")),
    time: Flag.Finite('time').pipe(Flag.withSchema(ShowSeconds), Flag.optional, Flag.withMetavar('seconds'), Flag.withDescription('Start the Score at this moment, 0 to 90 seconds, held there unless --playing')),
    view: Flag.Literals('view', StageView.literals).pipe(Flag.optional, Flag.withDescription("Watch from this View instead of the map's AudienceCamera")),
  },
  capture,
).pipe(Command.withDescription("Capture one settled frame of the game into Saved/Agent/<name>.png, and with --perf its frame times, with the engine's agent capture; the verdict comes from the files it wrote"));
