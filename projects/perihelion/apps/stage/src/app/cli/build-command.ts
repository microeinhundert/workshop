import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { runEngine } from '#src/shared/api/engine-process.ts';
import { buildRun } from '#src/shared/lib/engine-runs.ts';
import { readyStage } from '#src/shared/lib/stage-readiness.ts';

/**
 * `build`: compiles the editor target with the project's modules.
 */
export const buildCommand = Command.make('build', {}, () => {
  return Effect.gen(function* () {
    const { engine, stage } = yield* readyStage;

    yield* runEngine(buildRun(engine, stage));
  });
}).pipe(Command.withDescription('Build the editor target (PerihelionEditor, Mac, Development) with the C++ of the runtime and editor modules'));
