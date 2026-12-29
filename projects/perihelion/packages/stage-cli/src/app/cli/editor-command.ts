import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { runAttended } from '#src/features/engine-runs/api/engine-process.ts';
import { editorRun } from '#src/features/engine-runs/model/engine-runs.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';

/**
 * Opens the built project in the editor, with its MCP server.
 */
const editor = Effect.fn('editor')(function* () {
  const { engine, stage } = yield* builtStage;

  yield* runAttended(editorRun(engine, stage));
});

/**
 * `editor`: opens the project in the editor.
 */
export const editorCommand = Command.make('editor', {}, editor).pipe(Command.withDescription('Open the project in the Unreal editor'));
