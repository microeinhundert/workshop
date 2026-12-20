import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { runEngine } from '#src/shared/api/engine-process.ts';
import { generateRun } from '#src/shared/lib/engine-runs.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';

/**
 * `generate`: runs the Generator, which writes the stage's content.
 */
export const generateCommand = Command.make('generate', {}, () => {
  return Effect.gen(function* () {
    const { engine, stage } = yield* builtStage;

    yield* runEngine(generateRun(engine, stage));
  });
}).pipe(Command.withDescription("Run the Generator headless: it writes the stage's meshes, materials and map into Content/"));
