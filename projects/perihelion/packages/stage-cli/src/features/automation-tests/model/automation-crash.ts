import { Array, Function, Option, pipe, String } from 'effect';

import { AutomationTestsCrashed } from '#src/features/automation-tests/model/automation-failures.ts';
import { crashLines, groupOf } from '#src/features/engine-runs/model/engine-crash.ts';

/**
 * The start or the end of a Spec: `LogAutomationController: Display: Test Started. Name={<name>} Path={<full name>}`.
 */
const SPEC_LINE = /LogAutomationController: [^\n]*?Test (?<state>Started|Completed)\.[^\n]* Path=\{(?<path>[^\n]+)\}/gu;

/**
 * When a run crashed, in words: in the Spec that had started and not ended, after the last one that had, or before any.
 */
const momentOf = (log: string) => {
  const last = pipe(log, String.matchAll(SPEC_LINE), Array.fromIterable, Array.last);

  return pipe(
    groupOf(last, 'path'),
    Option.match({
      onNone: Function.constant('before a Spec started'),
      onSome: (path) => {
        if (Option.contains(groupOf(last, 'state'), 'Started')) {
          return `in ${path}`;
        }

        return `after ${path} had ended`;
      },
    }),
  );
};

/**
 * The crash that ended a run of the Automation tests before it had written their report, from
 * the log the run wrote into a file: when it came (the Spec that ran), the assertion or the
 * fatal error in the engine's words, the first function of the stage's own in the stack where
 * there is one, that there is no report, and the file. None where the log holds no crash.
 */
export const crashOf = (log: string, file: string): Option.Option<AutomationTestsCrashed> => {
  return Option.map(crashLines(log), (lines) => {
    return AutomationTestsCrashed.make({
      message: Array.join([`The Automation tests crashed ${momentOf(log)}:`, ...lines, `No report was written; the run’s log: ${file}`], '\n'),
    });
  });
};
