import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { runEngine } from '#src/shared/api/engine-process.ts';
import { editorRun } from '#src/shared/lib/engine-runs.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';

/**
 * `editor`: opens the project in the editor.
 */
export const editorCommand = Command.make('editor', {}, () => {
  return Effect.gen(function* () {
    const { engine, stage } = yield* builtStage;

    yield* runEngine(editorRun(engine, stage));
  });
}).pipe(Command.withDescription('Open the project in the Unreal editor'));
