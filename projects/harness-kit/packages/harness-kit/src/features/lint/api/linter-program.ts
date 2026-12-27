import { runProcessUntilExit } from '@microeinhundert/effect-kit';
import { Effect, String } from 'effect';

import type { LinterEnd } from '#src/features/lint/model/lint-problem.ts';
import { toolProcess } from '#src/features/project-tool/api/tool-process.ts';
import type { ToolCommand } from '#src/features/project-tool/model/project-tool.ts';

/**
 * Runs a linter's command in the folder the Policy works in (`toolProcess`) and gives how it ended, its standard error
 * after its standard output. One that cannot be started or watched to its end fails with `PlatformError`, one a signal
 * ended with `ProcessSignalled`. It is judged when it exits, though a daemon it started holds its output open. It has
 * no deadline of its own: the caller bounds it by the time the linters of a stop share.
 */
export const runLinter = Effect.fn('runLinter')(function* (root: string, command: ToolCommand) {
  const linter = yield* toolProcess(root, command, 'pipe');
  const run = yield* runProcessUntilExit(linter);

  const end: LinterEnd = {
    exitCode: run.exitCode,
    output: String.concat(run.stdout, run.stderr),
  };

  return end;
});
