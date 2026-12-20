import { ShowSeconds, StageView, UnrealView } from '@microeinhundert/perihelion-remote-control';
import { Console, Effect, Option, Path, Schema } from 'effect';
import { Command, Flag } from 'effect/cli';

import { resolutionFlag } from '#src/app/cli/resolution-flag.ts';
import { clearCaptureFiles, verifyCaptureFiles } from '#src/shared/api/capture-files.ts';
import { runEngine } from '#src/shared/api/engine-process.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';
import { CaptureName, DEFAULT_CAPTURE_NAME } from '#src/shared/model/capture-name.ts';
import { captureFiles, type CaptureRequest } from '#src/shared/model/capture-request.ts';
import { captureRun } from '#src/shared/model/engine-runs.ts';
import type { Resolution } from '#src/shared/model/resolution.ts';

/**
 * The flags of `capture`.
 */
interface CaptureFlags {
  readonly name: string;
  readonly perf: Option.Option<number>;
  readonly playing: boolean;
  readonly resolution: Resolution;
  readonly screenPercentage: Option.Option<number>;
  readonly time: Option.Option<number>;
  readonly view: Option.Option<StageView>;
}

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
 * Captures one settled frame of the built stage and, where asked, its frame times, and prints the files written once
 * every one is there.
 */
const capture = Effect.fn('capture')(function* (flags: CaptureFlags) {
  const path = yield* Path.Path;
  const { engine, stage } = yield* builtStage;

  const request: CaptureRequest = {
    isPlaying: flags.playing,
    name: flags.name,
    perfSeconds: flags.perf,
    resolution: flags.resolution,
    screenPercentage: flags.screenPercentage,
    seconds: flags.time,
    viewName: yield* Effect.transposeOption(Option.map(flags.view, unrealViewName)).pipe(Effect.orDie),
  };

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
    name: Flag.String('name').pipe(Flag.withSchema(CaptureName), Flag.withDefault(DEFAULT_CAPTURE_NAME), Flag.withDescription('The name the files are written under, in Saved/Agent/: letters, digits, _, . and -')),
    perf: Flag.Int('perf').pipe(Flag.withSchema(Schema.Int.check(Schema.isGreaterThan(0))), Flag.optional, Flag.withDescription('Also record this many seconds of frame, game, render and GPU times after the frame')),
    playing: Flag.Boolean('playing').pipe(Flag.withDefault(false), Flag.withDescription('Let the Score play on from --time instead of holding the moment')),
    resolution: resolutionFlag,
    screenPercentage: Flag.Int('screen-percentage').pipe(Flag.withSchema(ScreenPercentage), Flag.optional, Flag.withDescription('Render at this percentage of the resolution, 1 to 400, as r.ScreenPercentage does')),
    time: Flag.Finite('time').pipe(Flag.withSchema(ShowSeconds), Flag.optional, Flag.withMetavar('seconds'), Flag.withDescription('Start the Score at this moment, 0 to 90 seconds, held there unless --playing')),
    view: Flag.Literals('view', StageView.literals).pipe(Flag.optional, Flag.withDescription("Watch from this View instead of the map's AudienceCamera")),
  },
  capture,
).pipe(Command.withDescription("Capture one settled frame of the game into Saved/Agent/<name>.png, and with --perf its frame times, with the engine's agent capture; the verdict comes from the files it wrote"));
