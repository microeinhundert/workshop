import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { runEngine } from '#src/shared/api/engine-process.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';
import { generateRun } from '#src/shared/model/engine-runs.ts';

/**
 * Runs the Generator of the built project headless.
 */
const generate = Effect.fn('generate')(function* () {
  const { engine, stage } = yield* builtStage;

  yield* runEngine(generateRun(engine, stage));
});

/**
 * `generate`: runs the Generator, which writes the stage's content.
 */
export const generateCommand = Command.make('generate', {}, generate).pipe(Command.withDescription("Run the Generator headless: it writes the stage's meshes, materials and map into Content/"));
