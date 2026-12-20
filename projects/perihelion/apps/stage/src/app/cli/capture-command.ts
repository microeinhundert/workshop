import { Console, Effect, Option, Path, Schema } from 'effect';
import { Command, Flag } from 'effect/cli';

import { resolutionFlag } from '#src/app/cli/resolution-flag.ts';
import { runEngine } from '#src/shared/api/engine-process.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';
import { CaptureName, DEFAULT_CAPTURE_NAME } from '#src/shared/model/capture-name.ts';
import { captureRun } from '#src/shared/model/engine-runs.ts';
import type { Resolution } from '#src/shared/model/resolution.ts';

/**
 * The flags of `capture`.
 */
interface CaptureFlags {
  readonly name: string;
  readonly perf: Option.Option<number>;
  readonly resolution: Resolution;
}

/**
 * Captures one settled frame of the built stage and, where asked, its frame times, printing the files written.
 */
const capture = Effect.fn('capture')(function* ({ name, perf, resolution }: CaptureFlags) {
  const path = yield* Path.Path;
  const { engine, stage } = yield* builtStage;

  yield* runEngine(
    captureRun(engine, stage, {
      name,
      perfSeconds: perf,
      resolution,
    }),
  );

  const folder = path.join(stage.root, 'Saved/Agent');

  yield* Console.log(`captured ${path.join(folder, `${name}.png`)}`);

  if (Option.isSome(perf)) {
    yield* Console.log(`measured ${path.join(folder, `${name}.perf.json`)}`);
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
    resolution: resolutionFlag,
  },
  capture,
).pipe(Command.withDescription("Capture one settled frame of the game into Saved/Agent/<name>.png, and with --perf its frame times, with the engine's agent capture"));
