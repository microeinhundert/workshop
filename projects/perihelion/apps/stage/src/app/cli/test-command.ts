import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { runEngine } from '#src/shared/api/engine-process.ts';
import { testRun } from '#src/shared/lib/engine-runs.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';

/**
 * `test`: runs the project's Automation tests.
 */
export const testCommand = Command.make('test', {}, () => {
  return Effect.gen(function* () {
    const { engine, stage } = yield* builtStage;

    yield* runEngine(testRun(engine, stage));
  });
}).pipe(Command.withDescription("Run the project's Automation tests (Perihelion.*) headless, without rendering"));
