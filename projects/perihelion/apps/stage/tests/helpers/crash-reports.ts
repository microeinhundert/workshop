import { unindent } from '@microeinhundert/effect-kit';
import type { ProcessAnswer } from '@microeinhundert/test-kit';
import { Array, type Effect, flow, Option, pipe, String, Tuple } from 'effect';

import { withEngineResult } from '#tests/helpers/agent-runs.ts';
import { argumentsOf, withWrittenFiles } from '#tests/helpers/stage-fixtures.ts';

/**
 * How the engine ends as it crashes in agent mode.
 */
export const CRASHED: ProcessAnswer = {
  exitCode: 3,
  stderr: '',
  stdout: '',
};

/**
 * The folder the engine writes the report of a crash of its process 40981 into, among those of other crashes.
 */
export const CRASH_REPORT = 'CrashReport-UE-Perihelion-pid-40981-D59DCC6C7A4E589A0A63838E494568C0';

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
 * Runs an effect whose engine writes the report of its crash among the crash reports of the stand-in project, and the
 * result file of a crash where its command line names it; for an effect run under `withScriptedProcesses`.
 */
export const withCrashReport = <Value, Failure, Requirements>(effect: Effect.Effect<Value, Failure, Requirements>) => {
  return withWrittenFiles(withEngineResult(CRASHED_RESULT_TEXT)(effect), {
    filesOf: flow(argumentsOf, (args) => {
      return pipe(
        Array.head(args),
        Option.filter(String.endsWith('Perihelion.uproject')),
        Option.map((project) => {
          return Tuple.make(pipe(project, String.replace(/[^/]+$/u, `Saved/Crashes/${CRASH_REPORT}`)), 'CrashContext.runtime-xml');
        }),
        Option.toArray,
      );
    }),
    text: '<FGenericCrashContext/>',
  });
};
