import { atLeast } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Console, Effect, Function, Option, Path, Schema } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { type PlacementFlags, placementFlags, stagePlacement } from '#src/app/cli/placement-flags.ts';
import { schemaFlag } from '#src/app/cli/schema-flag.ts';
import { wordFlag } from '#src/app/cli/word-flag.ts';
import { clearCaptureFiles, verifyCaptureFiles, verifySequence } from '#src/shared/api/capture-files.ts';
import { completeRecord } from '#src/shared/api/capture-record.ts';
import { inEngineTurn } from '#src/shared/api/engine-line.ts';
import { runGameCleanly } from '#src/shared/api/game-run.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';
import { CaptureName, DEFAULT_CAPTURE_NAME } from '#src/shared/model/capture-name.ts';
import { captureFiles, type CaptureRequest } from '#src/shared/model/capture-request.ts';
import { FrameRate, requireSequence, sequenceFolder } from '#src/shared/model/capture-sequence.ts';
import type { EngineRun } from '#src/shared/model/engine-run.ts';
import { captureRun } from '#src/shared/model/engine-runs.ts';
import { FlashWarningControl } from '#src/shared/model/flash-warning.ts';
import type { Resolution } from '#src/shared/model/resolution.ts';
import { OPENING_VIEW } from '#src/shared/model/stage-opening.ts';

/**
 * The flags of `capture`: those that place the run, and those of what it records.
 */
interface CaptureFlags extends PlacementFlags {
  readonly frameRate: Option.Option<number>;
  readonly frames: number;
  readonly name: string;
  readonly perf: Option.Option<number>;
  readonly resolution: Resolution;
  readonly sequence: Option.Option<number>;
  readonly warning: Option.Option<FlashWarningControl>;
}

/**
 * How many frames a capture lets the image settle for where none are asked, the engine's own number: enough for two
 * captures of one held moment to agree to about 0.1/255.
 */
const DEFAULT_CAPTURE_FRAMES = 30;

/**
 * What the flags ask a capture to record, and where they place the stage for it: fails as {@link stagePlacement} does,
 * and with `CaptureSequenceRefused` where they ask for a sequence in a way it cannot be given.
 */
const captureRequest = Effect.fn('captureRequest')(function* (flags: CaptureFlags) {
  const request: CaptureRequest = {
    ...(yield* stagePlacement(flags)),
    frames: flags.frames,
    name: flags.name,
    perfSeconds: flags.perf,
    resolution: flags.resolution,
    sequence: yield* Effect.fromResult(requireSequence(flags)),
    view: Option.getOrElse(flags.view, Function.constant(OPENING_VIEW)),
    warning: flags.warning,
  };

  return request;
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
 * Runs a capture in place of an earlier one of its name, and records in the frame's record where and when it was taken,
 * the console variables the run set and the internal resolution it rendered at, once the run is clean and every file is
 * there: all in the run's own turn, since every capture of the name in the checkout writes the same files.
 */
const takeCapture = Effect.fnUntraced(function* (run: EngineRun, captures: string, request: CaptureRequest) {
  const path = yield* Path.Path;

  yield* clearCaptureFiles(captures, [...captureFiles(request), sequenceFolder(request.name)]);

  // The run's log names the size the stage's view rendered at, which the record takes.
  const logged = yield* runGameCleanly(run);

  yield* verifyCapture(captures, request);
  yield* completeRecord(path.join(captures, `${request.name}.json`), request, logged);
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
    ...placementFlags,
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
    sequence: schemaFlag(Primitive.Int, 'sequence', Schema.Int.check(atLeast(2))).pipe(
      Flag.optional,
      Flag.withMetavar('frames'),
      Flag.withDescription(
        'Also write this many frames one after the other into Saved/Agent/<name>.frames/, once the image settled: of the held moment, where only the renderer changes, or with --playing of the show from --time on. Measure them with `npm run compare:sequence -- <folder>`',
      ),
    ),
    warning: wordFlag('warning', FlashWarningControl.literals).pipe(Flag.optional, Flag.withDescription('Show the flash warning over the stage, opened on the button that starts the show or on the choice to soften the flashes; not in a --sequence')),
  },
  capture,
).pipe(Command.withDescription("Capture one settled frame of the game into Saved/Agent/<name>.png, with --perf its frame times and with --sequence a run of consecutive frames, with the engine's agent capture; the verdict comes from the files it wrote"));
