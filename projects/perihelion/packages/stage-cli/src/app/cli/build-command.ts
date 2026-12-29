import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { runTool } from '#src/features/engine-runs/api/engine-process.ts';
import { buildRun } from '#src/features/engine-runs/model/engine-runs.ts';
import { readyStage } from '#src/shared/lib/stage-readiness.ts';

/**
 * Compiles the editor target with the project's modules, once Xcode and the engine are ready.
 */
const build = Effect.fn('build')(function* () {
  const { engine, stage } = yield* readyStage;

  yield* runTool(buildRun(engine, stage));
});

/**
 * `build`: compiles the editor target with the project's modules.
 */
export const buildCommand = Command.make('build', {}, build).pipe(Command.withDescription('Build the editor target (PerihelionEditor, Mac, Development) with the C++ of the runtime and editor modules'));
