import { atLeast, between, ShowSeconds, StageView, UnrealView } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Array, Console, Effect, Option, Path, pipe, Schema } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { resolutionFlag } from '#src/app/cli/resolution-flag.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { wordFlag } from '#src/app/cli/word-flag.ts';
import { clearCaptureFiles, verifyCaptureFiles, verifySequence } from '#src/shared/api/capture-files.ts';
import { completeRecord } from '#src/shared/api/capture-record.ts';
import { inEngineTurn } from '#src/shared/api/engine-line.ts';
import { readRunLog } from '#src/shared/api/engine-log.ts';
import { runEngineCleanly } from '#src/shared/api/engine-result.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';
import { CaptureName, DEFAULT_CAPTURE_NAME } from '#src/shared/model/capture-name.ts';
import { type CameraFlags, captureFiles, type CaptureRequest, requireCameraPlacement } from '#src/shared/model/capture-request.ts';
import { requireSequence, sequenceFolder } from '#src/shared/model/capture-sequence.ts';
import { type ConsoleSetting, ConsoleSettingText, requireDistinctSettings, screenPercentageSetting } from '#src/shared/model/console-setting.ts';
import type { EngineRun } from '#src/shared/model/engine-run.ts';
import { captureRun } from '#src/shared/model/engine-runs.ts';
import { requireOwnMaterials } from '#src/shared/model/material-fallbacks.ts';
import { PlanPointText } from '#src/shared/model/plan-point.ts';
import type { Resolution } from '#src/shared/model/resolution.ts';

/**
 * The flags of `capture`: those of a camera placed by hand, and the rest.
 */
interface CaptureFlags extends CameraFlags {
  readonly frameRate: Option.Option<number>;
  readonly frames: number;
  readonly name: string;
  readonly perf: Option.Option<number>;
  readonly playing: boolean;
  readonly resolution: Resolution;
  readonly screenPercentage: Option.Option<number>;
  readonly sequence: Option.Option<number>;
  readonly set: readonly ConsoleSetting[];
  readonly time: Option.Option<number>;
  readonly view: Option.Option<StageView>;
}

/**
 * A focal length a cine lens on the stage camera's sensor has, millimetres: 4 to 1000.
 */
const FocalLength = Schema.Finite.check(between(4, 1000));

/**
 * The rate of a sequence, frames a second: 1 to 240.
 */
const FrameRate = Schema.Int.check(between(1, 240));

/**
 * A View by the name of its `EPerihelionView` enumerator, which the stage's command line takes.
 */
const unrealViewName = Schema.encodeEffect(UnrealView);

/**
 * How many frames a capture lets the image settle for where none are asked, the engine's own number: enough for two
 * captures of one held moment to agree to about 0.1/255.
 */
const DEFAULT_CAPTURE_FRAMES = 30;

/**
 * A screen percentage the engine renders at: above 0, up to four times the resolution.
 */
const ScreenPercentage = Schema.Int.check(between(1, 400));

/**
 * What the flags ask a capture to record, from where, when and with which console variables (the screen percentage
 * first, then each `--set`): fails with `CameraUnplaced` where they place half a camera, with `CaptureSequenceRefused`
 * where they ask for a sequence in a way it cannot be given, and with `CaptureSettingRepeated` where they set one
 * variable twice.
 */
const captureRequest = Effect.fn('captureRequest')(function* (flags: CaptureFlags) {
  const settings = pipe(flags.screenPercentage, Option.map(screenPercentageSetting), Option.toArray, Array.appendAll(flags.set));

  const request: CaptureRequest = {
    camera: yield* Effect.fromResult(requireCameraPlacement(flags)),
    frames: flags.frames,
    isPlaying: flags.playing,
    name: flags.name,
    perfSeconds: flags.perf,
    resolution: flags.resolution,
    seconds: flags.time,
    sequence: yield* Effect.fromResult(requireSequence(flags)),
    settings: yield* Effect.fromResult(requireDistinctSettings(settings)),
    viewName: yield* Effect.transposeOption(Option.map(flags.view, unrealViewName)).pipe(Effect.orDie),
  };

  return request;
});

/**
 * Runs a capture of the game and passes on what it left in its own log and result file, since a run that exits with 0
 * may still have failed: fails as `generate` does with `EngineRunUnclean` where the engine does not call the run ok or
 * it logged an error, such as the stage's for a material that did not compile, and also where its result file records
 * or its log warns that the engine drew its grey default material in place of one that did not compile or that misses
 * a usage flag. Gives the run's log, which names the size the stage's view rendered at.
 */
const runCaptureCleanly = Effect.fn('runCaptureCleanly')(function* (run: EngineRun) {
  const { log, result } = yield* runEngineCleanly(run);
  const logged = yield* readRunLog(log);

  yield* Effect.fromResult(requireOwnMaterials(run.title, logged, result));

  return logged;
});

/**
 * The verdict of a capture whose run is clean, from what it left in the captures folder: fails with `CaptureIncomplete`
 * where a file, or a frame of the sequence it asked for, is missing.
 */
const verifyCapture = Effect.fn('verifyCapture')(function* (captures: string, request: CaptureRequest) {
  const path = yield* Path.Path;

  yield* verifyCaptureFiles(captures, captureFiles(request));

  if (Option.isSome(request.sequence)) {
    yield* verifySequence(path.join(captures, sequenceFolder(request.name)), request.sequence.value.frames);
  }
});

/**
 * Prints the files a capture wrote into the captures folder: its frame and, where it wrote them, its frame times and
 * the folder of its sequence.
 */
const printCaptured = Effect.fn('printCaptured')(function* (captures: string, request: CaptureRequest) {
  const path = yield* Path.Path;

  yield* Console.log(`captured ${path.join(captures, `${request.name}.png`)}`);

  if (Option.isSome(request.perfSeconds)) {
    yield* Console.log(`measured ${path.join(captures, `${request.name}.perf.json`)}`);
  }

  if (Option.isSome(request.sequence)) {
    yield* Console.log(`captured ${request.sequence.value.frames} frames in ${path.join(captures, sequenceFolder(request.name))}`);
  }
});

/**
 * Runs a capture in place of an earlier one of its name, and records in the frame's record the console variables the
 * run set and the internal resolution it rendered at, once the run is clean and every file is there: all in the run's
 * own turn, since every capture of the name in the checkout writes the same files.
 */
const takeCapture = Effect.fnUntraced(function* (run: EngineRun, captures: string, request: CaptureRequest) {
  const path = yield* Path.Path;

  yield* clearCaptureFiles(captures, [...captureFiles(request), sequenceFolder(request.name)]);

  const logged = yield* runCaptureCleanly(run);

  yield* verifyCapture(captures, request);
  yield* completeRecord(path.join(captures, `${request.name}.json`), request.settings, logged);
});

/**
 * Captures one settled frame of the built stage and, where asked, its frame times or a sequence of frames, and prints
 * the files written.
 */
const capture = Effect.fn('capture')(function* (flags: CaptureFlags) {
  const request = yield* captureRequest(flags);
  const { engine, stage } = yield* builtStage;
  const run = captureRun(engine, stage, request);

  yield* inEngineTurn(run.title, takeCapture(run, stage.captures, request));
  yield* printCaptured(stage.captures, request);
});

/**
 * `capture`: captures one settled frame of the game and, where asked, its frame times or a sequence of frames.
 */
export const captureCommand = Command.make(
  'capture',
  {
    camera: schemaFlag(Primitive.String, 'camera', PlanPointText).pipe(
      Flag.optional,
      Flag.withMetavar('X,Y,Z'),
      Flag.withDescription("Take the frame through a camera standing here, in the stage plan's metres (across, up, toward the audience), for a close-up no View frames; needs --target. Join a point that starts with a minus with =, as --camera=-7.6,2.1,2.8"),
    ),
    focalLength: schemaFlag(Primitive.Finite, 'focal-length', FocalLength).pipe(Flag.optional, Flag.withMetavar('millimetres'), Flag.withDescription('The focal length of the camera --camera places, 4 to 1000 mm; 50 where not given')),
    frameRate: schemaFlag(Primitive.Int, 'frame-rate', FrameRate).pipe(
      Flag.optional,
      Flag.withMetavar('frames a second'),
      Flag.withDescription('How many frames of a --sequence one second of the show has, 1 to 240; 30 where not given, about what the stage plays at'),
    ),
    frames: schemaFlag(Primitive.Int, 'frames', Schema.Int.check(atLeast(1))).pipe(
      Flag.withDefault(DEFAULT_CAPTURE_FRAMES),
      Flag.withDescription('Let the image settle for this many frames before it is written: at 30, two captures of one held moment differ by about 0.1/255 from the temporal history; at 240 by 0.006 to 0.05'),
    ),
    name: schemaFlag(Primitive.String, 'name', CaptureName).pipe(Flag.withDefault(DEFAULT_CAPTURE_NAME), Flag.withDescription('The name the files are written under, in Saved/Agent/: letters, digits, _, . and -')),
    perf: schemaFlag(Primitive.Int, 'perf', Schema.Int.check(atLeast(1))).pipe(Flag.optional, Flag.withDescription('Also record this many seconds of frame, game, render and GPU times after the frame')),
    playing: Flag.Boolean('playing').pipe(Flag.withDefault(false), Flag.withDescription('Let the Score play on from --time instead of holding the moment')),
    resolution: resolutionFlag,
    screenPercentage: schemaFlag(Primitive.Int, 'screen-percentage', ScreenPercentage).pipe(Flag.optional, Flag.withDescription('Render at this percentage of the resolution, 1 to 400, as r.ScreenPercentage does')),
    sequence: schemaFlag(Primitive.Int, 'sequence', Schema.Int.check(atLeast(2))).pipe(
      Flag.optional,
      Flag.withMetavar('frames'),
      Flag.withDescription(
        'Also write this many frames one after the other into Saved/Agent/<name>.frames/, once the image settled: of the held moment, where only the renderer changes, or with --playing of the show from --time on. Measure them with `npm run compare:sequence -- <folder>`',
      ),
    ),
    set: schemaFlag(Primitive.String, 'set', ConsoleSettingText).pipe(
      Flag.atLeast(0),
      Flag.withMetavar('name=number'),
      Flag.withDescription(
        "Set a console variable of r., sg., fx., t. or Perihelion. to a number for this run alone, as r.Lumen.Reflections.Allow=0; repeat it for more, and read them back under set_cvars in the capture's record. The engine passes over a name it does not know and a variable marked as a cheat",
      ),
    ),
    target: schemaFlag(Primitive.String, 'target', PlanPointText).pipe(
      Flag.optional,
      Flag.withMetavar('X,Y,Z'),
      Flag.withDescription("The point the camera --camera places looks at and focuses on, in the stage plan's metres. Join a point that starts with a minus with =, as --target=-1,1.5,0.25"),
    ),
    time: schemaFlag(Primitive.Finite, 'time', ShowSeconds).pipe(Flag.optional, Flag.withMetavar('seconds'), Flag.withDescription('Start the Score at this moment, 0 to 90 seconds, held there unless --playing')),
    view: wordFlag('view', StageView.literals).pipe(Flag.optional, Flag.withDescription('The View the stage’s camera, PerihelionCamera, watches from (floor where none is given)')),
  },
  capture,
).pipe(Command.withDescription("Capture one settled frame of the game into Saved/Agent/<name>.png, with --perf its frame times and with --sequence a run of consecutive frames, with the engine's agent capture; the verdict comes from the files it wrote"));
