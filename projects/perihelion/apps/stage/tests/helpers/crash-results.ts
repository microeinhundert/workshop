import { unindent } from '@microeinhundert/effect-kit';
import type { ProcessAnswer } from '@microeinhundert/test-kit';

import { withEngineResult } from '#tests/helpers/agent-runs.ts';

/**
 * How the engine ends as it crashes in agent mode.
 */
export const CRASHED: ProcessAnswer = {
  exitCode: 3,
  stderr: '',
  stdout: '',
};

/**
 * The result file of a run that crashed as it exited, as the engine writes it over the one of its clean end, beside the
 * fields the command does not read.
 */
export const CRASHED_RESULT_TEXT = unindent`
  {
   "schema": 1,
   "kind": "ue_process_result",
   "exit_code": 3,
   "reason": "fatal_or_crash",
   "agent_mode": true,
   "exe": "UnrealEditor-Cmd",
   "pid": 40981,
   "exit_request": null,
   "fatal_message": null
  }
`;

/**
 * The short result file the engine writes first as it crashes, which stays where it cannot write the whole one
 * (`WriteCrashRecordNoAlloc`).
 */
export const SHORT_CRASHED_RESULT_TEXT = '{"schema": 1, "kind": "ue_process_result", "exit_code": 3, "reason": "fatal_or_crash", "partial": true}';

/**
 * Runs an effect whose engine writes the result file of a crash where its command line names it; for an effect run
 * under `withScriptedProcesses`.
 */
export const withCrashResult = withEngineResult(CRASHED_RESULT_TEXT);
