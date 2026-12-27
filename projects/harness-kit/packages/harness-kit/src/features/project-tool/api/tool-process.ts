import { PROCESS_GRACE } from '@microeinhundert/effect-kit';
import { Effect } from 'effect';
import { ChildProcess } from 'effect/process';

import type { ToolCommand } from '#src/features/project-tool/model/project-tool.ts';
import { programVariables } from '#src/shared/api/program-lookup.ts';

/**
 * The process of a tool's command: run without a shell in the folder the Policy works in, with the hook's `PATH` and
 * nothing on its standard input. Its output goes where the caller says: a pipe the caller reads, or nowhere, so that a
 * child it leaves in the background cannot hold the run open past its exit.
 */
export const toolProcess = Effect.fnUntraced(function* (root: string, [program, ...args]: ToolCommand, output: 'ignore' | 'pipe') {
  const env = yield* programVariables;

  return ChildProcess.make(program, args, {
    cwd: root,
    env,
    extendEnv: true,
    forceKillAfter: PROCESS_GRACE,
    stderr: output,
    stdin: 'ignore',
    stdout: output,
  });
});
