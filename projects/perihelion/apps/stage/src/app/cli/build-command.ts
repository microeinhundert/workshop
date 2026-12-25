import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { runEngine } from '#src/shared/api/engine-process.ts';
import { readyStage } from '#src/shared/lib/stage-readiness.ts';
import { buildRun } from '#src/shared/model/engine-runs.ts';

/**
 * Compiles the editor target with the project's modules, once Xcode and the engine are ready.
 */
const build = Effect.fn('build')(function* () {
  const { engine, stage } = yield* readyStage;

  yield* runEngine(buildRun(engine, stage));
});

/**
 * `build`: compiles the editor target with the project's modules.
 */
export const buildCommand = Command.make('build', {}, build).pipe(Command.withDescription('Build the editor target (PerihelionEditor, Mac, Development) with the C++ of the runtime and editor modules'));
