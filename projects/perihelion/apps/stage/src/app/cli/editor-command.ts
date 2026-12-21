import { Effect } from 'effect';
import { Command } from 'effect/cli';

import { runEngineInTurn } from '#src/shared/api/engine-line.ts';
import { builtStage } from '#src/shared/lib/stage-readiness.ts';
import { editorRun } from '#src/shared/model/engine-runs.ts';

/**
 * Opens the built project in the editor, with its MCP server.
 */
const editor = Effect.fn('editor')(function* () {
  const { engine, stage } = yield* builtStage;

  yield* runEngineInTurn(editorRun(engine, stage));
});

/**
 * `editor`: opens the project in the editor.
 */
export const editorCommand = Command.make('editor', {}, editor).pipe(Command.withDescription('Open the project in the Unreal editor'));
