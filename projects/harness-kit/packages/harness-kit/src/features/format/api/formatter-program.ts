import { runBoundedProcess } from '@microeinhundert/effect-kit';
import { type Duration, Effect, String } from 'effect';

import type { FormatterEnd } from '#src/features/format/model/format-refusal.ts';
import { toolProcess } from '#src/features/project-tool/api/tool-process.ts';
import type { ToolCommand } from '#src/features/project-tool/model/project-tool.ts';

/**
 * Runs a formatter's command in the folder the Policy works in (`toolProcess`) and gives how it ended, its standard
 * error after its standard output. It ends with its exit, so a child it leaves in the background cannot hold the run
 * open; that child is stopped with it, unless it is a daemon in a process group of its own. One that is still running
 * at the deadline is stopped and fails with `ProcessTimedOut`, one that cannot be started with `ProcessNotStarted`, one
 * whose end or output cannot be observed with `ProcessLost`, one a signal ended with `ProcessSignalled`.
 */
export const runFormatter = Effect.fn('runFormatter')(function* (root: string, command: ToolCommand, deadline: Duration.Duration) {
  const formatter = yield* toolProcess(root, command, 'pipe');

  const run = yield* runBoundedProcess(formatter, deadline, {
    readUntil: 'exit',
  }).pipe(Effect.unwrapReason('ProcessUnfinished'));

  const end: FormatterEnd = {
    exitCode: run.exitCode,
    output: String.concat(run.stdout, run.stderr),
  };

  return end;
});
