import type { Deadline } from '@microeinhundert/effect-kit';
import { Effect, Option, String } from 'effect';

import type { LinterEnd } from '#src/features/lint/model/lint-problem.ts';
import { toolProcess } from '#src/features/project-tool/api/tool-process.ts';
import type { ToolCommand } from '#src/features/project-tool/model/project-tool.ts';
import { runInTimeLeft } from '#src/features/scoped-check/api/check-process.ts';

/**
 * Runs a linter's command in the folder the Policy works in (`toolProcess`) within the time the linters of a stop
 * share, and gives how it ended, its standard error after its standard output; none where it did not end in time
 * (`runInTimeLeft`). One that cannot be started fails with `ProcessNotStarted`, one that cannot be watched to its end
 * with `ProcessLost`, one a signal ended with `ProcessSignalled`. It is judged when it exits, though a daemon it
 * started holds its output open.
 */
export const runLinter = Effect.fn('runLinter')(function* (root: string, command: ToolCommand, deadline: Deadline) {
  const linter = yield* toolProcess(root, command, 'pipe');
  const run = yield* runInTimeLeft(deadline, linter);

  return Option.map(run, ({ exitCode, stderr, stdout }): LinterEnd => {
    return {
      exitCode,
      output: String.concat(stdout, stderr),
    };
  });
});
