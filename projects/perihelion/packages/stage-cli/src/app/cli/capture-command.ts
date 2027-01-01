import { atLeast, between, LONGEST_SCORE } from '@microeinhundert/perihelion-remote-control/stage-terms';
import { Array, Cause, Console, Effect, Function, Option, Path, Schema, Struct } from 'effect';
import { Command, Flag, Primitive } from 'effect/cli';

import { type PlacementFlags, placementFlags, stagePlacement } from '#src/app/cli/placement-flags.ts';
import { fileFlag, folderFlag, schemaFlag } from '#src/app/cli/schema-flag.ts';
import { wordFlag } from '#src/app/cli/word-flag.ts';
import { verifyCaptureFiles, verifySequence } from '#src/features/captures/api/capture-files.ts';
import { completeRecord, recordLongestFrames } from '#src/features/captures/api/capture-record.ts';
import { frameFile, measuredProfile, measurementFile, recordFile, sequenceFolder } from '#src/features/captures/model/capture-file-names.ts';
import { CaptureName, DEFAULT_CAPTURE_NAME } from '#src/features/captures/model/capture-name.ts';
import { captureFiles, type CaptureRequest, lateStart, takenAt } from '#src/features/captures/model/capture-request.ts';
import { FrameRate, requireSequence } from '#src/features/captures/model/capture-sequence.ts';
import { FlashWarningControl } from '#src/features/captures/model/flash-warning.ts';
import { type RunEnd, runUnattended } from '#src/features/engine-runs/api/engine-process.ts';
import { cleanGame } from '#src/features/engine-runs/api/game-run.ts';
import type { UnattendedRun } from '#src/features/engine-runs/model/engine-run.ts';
import { captureRun } from '#src/features/engine-runs/model/engine-runs.ts';
import type { Resolution } from '#src/features/placement/model/resolution.ts';
import { LAUNCH_VIEW } from '#src/features/placement/model/stage-launch.ts';
import { readFrameTimes } from '#src/features/profile/lib/read-profile.ts';
import { type LongFrame, longFrameText, requireLongestFrames } from '#src/features/profile/model/longest-frames.ts';
import { placeScore } from '#src/features/served-folder/lib/place-score.ts';
import { serveFolderAsItStands } from '#src/features/served-folder/lib/served-folder.ts';
import { requireNamedScore } from '#src/features/served-folder/model/score-placement.ts';
import { requireRequestable } from '#src/features/sitting/model/requested-capture.ts';
import { RequestBodies } from '#src/features/sitting/model/sitting.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';
import type { ProjectLayout } from '#src/shared/model/project-layout.ts';

/**
 * The flags of `capture`: those that place the run, and those of what it records.
 */
interface CaptureFlags extends PlacementFlags {
  readonly folder: Option.Option<string>;
  readonly frameRate: Option.Option<number>;
  readonly frames: number;
  readonly name: string;
  readonly perf: Option.Option<number>;
  readonly request: readonly (readonly Schema.JsonObject[])[];
  readonly resolution: Resolution;
  readonly score: Option.Option<string>;
  readonly sequence: Option.Option<number>;
  readonly warning: Option.Option<FlashWarningControl>;
}

/**
 * How many frames a capture lets the image settle for where none are asked, the engine's
 * own number: enough for two captures of one held moment to agree to about 0.1/255.
 */
const DEFAULT_CAPTURE_FRAMES = 30;

/**
 * What the flags ask a capture to record, and where they place the stage for it: fails as {@link stagePlacement} does,
 * with `CaptureSequenceRefused` where they ask for a sequence in a way it cannot be given, and with `ScoreUnplaced`
 * where they ask for a Score in such a way or its folder holds not all it needs.
 */
const captureRequest = Effect.fn('captureRequest')(function* (flags: CaptureFlags) {
  const placement = yield* stagePlacement(flags);
  const sequence = yield* Effect.fromResult(requireSequence(flags));
  const named = yield* Effect.fromResult(requireNamedScore(flags));

  const score = yield* Effect.transposeOption(
    Option.map(named, ({ folder, name }) => {
      return placeScore(folder, name);
    }),
  );

  const request: CaptureRequest = {
    ...placement,
    frames: flags.frames,
    name: flags.name,
    perfSeconds: flags.perf,
    resolution: flags.resolution,
    score,
    sequence,
    view: Option.getOrElse(flags.view, Function.constant(LAUNCH_VIEW)),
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
 * The longest frames of a capture's measurement, read from the profile it was taken
 * in and added to the record of its frame times; none where it measured none. Fails
 * with `ProfileUnreadable` or `CaptureRecordUnreadable` where one of the two is not whole.
 */
const namedLongestFrames = Effect.fn('namedLongestFrames')(function* ({ captures, profiles }: ProjectLayout, request: CaptureRequest) {
  if (Option.isNone(request.perfSeconds)) {
    return Array.empty<LongFrame>();
  }

  const path = yield* Path.Path;
  const profile = path.join(profiles, measuredProfile(request.name));
  const times = yield* readFrameTimes(profile);
  const longest = yield* Effect.fromResult(requireLongestFrames(profile, times, request.perfSeconds.value));

  yield* recordLongestFrames(path.join(captures, measurementFile(request.name)), longest);

  return longest;
});

/**
 * Prints the files a capture wrote into the captures folder: its frame and, where it wrote
 * them, its frame times with the longest of them, and the folder of its sequence.
 */
const printCaptured = Effect.fn('printCaptured')(function* (captures: string, request: CaptureRequest, longest: readonly LongFrame[]) {
  const path = yield* Path.Path;

  yield* Console.log(`captured ${path.join(captures, frameFile(request.name))}`);

  if (Option.isSome(request.perfSeconds)) {
    yield* Console.log(`measured ${path.join(captures, measurementFile(request.name))}`);
  }

  if (Array.isReadonlyArrayNonEmpty(longest)) {
    yield* Console.log(`longest frames: ${Array.join(Array.map(longest, longFrameText), ', ')}`);
  }

  if (Option.isSome(request.sequence)) {
    yield* Console.log(`captured ${request.sequence.value.frames} frames in ${path.join(captures, sequenceFolder(request.name))}`);
  }
});

/**
 * The proof of a capture's run: that it is clean and left every file. Records in the frame's record where and when it
 * was taken, the console variables the run set and the internal resolution it rendered at: still in the run's turn,
 * since every capture of the name in the checkout writes the same files. Gives the longest frames it measured.
 */
const provenCapture = (stage: ProjectLayout, request: CaptureRequest) => {
  return Effect.fnUntraced(function* (end: RunEnd) {
    const path = yield* Path.Path;
    const { captures } = stage;

    // The run's log names the size the stage's view rendered at, which the record takes.
    const logged = yield* cleanGame(end);

    yield* verifyCapture(captures, request);
    yield* completeRecord(
      path.join(captures, recordFile(request.name)),
      {
        requests: [],
        settings: request.settings,
        taken: takenAt(request),
      },
      logged,
    );

    return yield* namedLongestFrames(stage, request);
  });
};

/**
 * Captures one settled frame of the built stage once it was sent the requests, as a sitting of one picture. Loads the
 * Remote Control client only here: a capture that sends nothing runs also where the client does not load.
 */
const captureRequested = Effect.fnUntraced(function* (request: CaptureRequest, requests: readonly Schema.JsonObject[]) {
  const sitting = yield* Effect.fromResult(requireRequestable(request, requests));
  const { engine, stage } = yield* builtStage;

  const { takeOnStage } = yield* Effect.tryPromise({
    catch: Cause.die,
    try: () => {
      return import('#src/app/cli/take-on-stage.ts');
    },
  }).pipe(Effect.catch(Effect.failCause));

  yield* takeOnStage(engine, stage, sitting);
  yield* printCaptured(stage.captures, request, []);
});

/**
 * Says where a sequence will not start at the second asked ({@link lateStart}).
 */
const sayLateStart = Effect.fnUntraced(function* (request: CaptureRequest) {
  const late = lateStart(request);

  if (Option.isSome(late)) {
    yield* Console.error(late.value);
  }
});

/**
 * A capture's run that is told where the folder of the Score it shows is served, for
 * the scope; the run as it is where it shows the built-in Show, which needs no folder.
 */
const servedRun = Effect.fnUntraced(function* (run: UnattendedRun, folder: Option.Option<string>) {
  if (Option.isNone(folder)) {
    return run;
  }

  const variables = yield* serveFolderAsItStands(folder.value);

  const served: UnattendedRun = {
    ...run,
    environment: Struct.assign(run.environment, variables),
  };

  return served;
});

/**
 * Captures one settled frame of the built stage and, where asked, its frame times
 * or a sequence of frames, and prints the files written. Says before the run
 * where a sequence will not start at the second asked, so that it can be stopped.
 * The folder of a Score it shows is served to the stage until the run ends.
 */
const capture = Effect.fn('capture')(function* (flags: CaptureFlags) {
  const request = yield* captureRequest(flags);
  const requests = Array.flatten(flags.request);

  if (Array.isReadonlyArrayNonEmpty(requests)) {
    return yield* captureRequested(request, requests);
  }

  const { engine, stage } = yield* builtStage;

  yield* sayLateStart(request);

  const run = yield* servedRun(captureRun(engine, stage, request), flags.folder);
  const longest = yield* runUnattended(run, provenCapture(stage, request));

  yield* printCaptured(stage.captures, request, longest);
}, Effect.scoped);

/**
 * `capture`: captures one settled frame of the game and, where asked, its frame times or a sequence of frames.
 */
export const captureCommand = Command.make(
  'capture',
  {
    ...placementFlags,
    folder: folderFlag('serve').pipe(
      Flag.optional,
      Flag.withDescription('The folder the --score lies in, with its Track, laid out as unreal:game takes it: tracks/<name>/sound.wav with its music.json, and scores/<name>.json. A relative path starts at the folder of the stage'),
    ),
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
    perf: schemaFlag(Primitive.Int, 'perf', Schema.Int.check(atLeast(1))).pipe(Flag.optional, Flag.withDescription('Also record this many seconds of frame, game, render and GPU times after the frame, and name the longest frames with their moment')),
    request: fileFlag('request', RequestBodies).pipe(
      Flag.atLeast(0),
      Flag.withDescription(
        'Send the stage the request in this JSON file, or each of the list it holds, before the frame: the body of a call to /remote/object/call, as the docs show it. Repeat it for more; they are sent in order, and the capture fails where the stage refuses one. The moment is held; not with --playing, --perf, --sequence or --warning, and in the --opening none that programs the stage, which the Opening plays without',
      ),
    ),
    score: schemaFlag(Primitive.String, 'score', Schema.NonEmptyString).pipe(
      Flag.optional,
      Flag.withMetavar('name'),
      Flag.withDescription('Show this Score of the --serve folder instead of the built-in Show, by its name there: the file scores/<name>.json without its ending'),
    ),
    sequence: schemaFlag(Primitive.Int, 'sequence', Schema.Int.check(atLeast(2))).pipe(
      Flag.optional,
      Flag.withMetavar('frames'),
      Flag.withDescription(
        'Also write this many frames one after the other into Saved/Agent/<name>.frames/, once the image settled: of the held moment, where only the renderer changes, or with --playing of the show from --time on. Measure them with `npm run compare:sequence -- <folder>`',
      ),
    ),
    time: schemaFlag(Primitive.Finite, 'time', Schema.Finite.check(between(0, LONGEST_SCORE))).pipe(
      Flag.optional,
      Flag.withMetavar('seconds'),
      Flag.withDescription('Start the Score at this moment, held there unless --playing: 0 to 90 seconds in the built-in Show, and up to 900 in a --score'),
    ),
    warning: wordFlag('warning', FlashWarningControl.literals).pipe(Flag.optional, Flag.withDescription('Show the flash warning over the stage, opened on the button that starts the show or on the choice to soften the flashes; not in a --sequence')),
  },
  capture,
).pipe(Command.withDescription("Capture one settled frame of the game into Saved/Agent/<name>.png, with --perf its frame times and with --sequence a run of consecutive frames, with the engine's agent capture; the verdict comes from the files it wrote"));
