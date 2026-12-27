import { runBoundedProcess } from '@microeinhundert/effect-kit';
import { type Duration, Effect, Function } from 'effect';

import { toolProcess } from '#src/features/project-tool/api/tool-process.ts';
import type { ToolCommand } from '#src/features/project-tool/model/project-tool.ts';

/**
 * Runs a formatter's command in the folder the Policy works in (`toolProcess`), to its end or its deadline, whichever
 * comes first: `true` when it ended, `false` when it was stopped at the deadline. Its exit code is ignored, as a
 * formatter that cannot format the file leaves it as it was, and its output is not even piped. One that cannot be
 * started fails with `ProcessNotStarted`, one whose end cannot be observed with `ProcessLost`, one a signal ended with
 * `ProcessSignalled`.
 */
export const runFormatter = Effect.fn('runFormatter')(function* (root: string, command: ToolCommand, deadline: Duration.Duration) {
  const formatter = yield* toolProcess(root, command, 'ignore');

  return yield* runBoundedProcess(formatter, deadline).pipe(Effect.as(true), Effect.catchReason('ProcessUnfinished', 'ProcessTimedOut', Function.constant(Effect.succeed(false))), Effect.unwrapReason('ProcessUnfinished'));
});
