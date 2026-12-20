import { Console, Effect, Option, Path, Schema } from 'effect';
import { Command, Flag } from 'effect/cli';

import { resolutionFlag } from '#src/app/cli/resolution-flag.ts';
import { runEngine } from '#src/shared/api/engine-process.ts';
import { captureRun } from '#src/shared/lib/engine-runs.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';
import { CaptureName, DEFAULT_CAPTURE_NAME } from '#src/shared/model/capture-name.ts';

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
  ({ name, perf, resolution }) => {
    return Effect.gen(function* () {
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
  },
).pipe(Command.withDescription("Capture one settled frame of the game into Saved/Agent/<name>.png, and with --perf its frame times, with the engine's agent capture"));
