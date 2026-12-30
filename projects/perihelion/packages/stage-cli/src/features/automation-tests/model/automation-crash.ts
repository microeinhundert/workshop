import { Array, Function, Option, pipe, String } from 'effect';

import { AutomationTestsCrashed } from '#src/features/automation-tests/model/automation-failures.ts';

/**
 * What the engine says of an assertion or a fatal error of its own that ends it, with the next
 * line of it, below a blank one or not, which tells the values an assertion failed on or what
 * the error is (`FMacErrorOutputDevice::Serialize`, `FUnixErrorOutputDevice::Serialize`):
 * `LogMac: Error: appError called: Assertion failed: …`.
 */
const FATAL_ERROR = /Log(?:Core|Mac): Error: appError called: (?<cause>[^\n]+(?:\n+(?!\[)[^\n]+)?)/u;

/**
 * What the engine says of the signal that ended it, the bad access or one it raised itself after a fatal error, on the
 * line below the heading of its stack: `SIGSEGV: invalid attempt to access memory at address 0x290`.
 */
const CRITICAL_ERROR = /[=]== Critical error: ===\n(?<cause>[^\n]+)/u;

/**
 * The first function of the stage's own modules in the stack of a crash:
 * `0x83628028 libUnrealEditor-Perihelion.dylib!UPerihelionStagePart::Assemble()   [UnknownFile])`,
 * and on Linux with the file and the line in the brackets.
 */
const STAGE_FRAME = /[=]== Critical error: ===[\s\S]*?libUnrealEditor-Perihelion\w*\.(?:dylib|so)!(?<frame>[^\n]+?) +\[/u;

/**
 * The start or the end of a Spec: `LogAutomationController: Display: Test Started. Name={<name>} Path={<full name>}`.
 */
const SPEC_LINE = /LogAutomationController: [^\n]*?Test (?<state>Started|Completed)\.[^\n]* Path=\{(?<path>[^\n]+)\}/gu;

/**
 * The text of a named group of a match, none where there is no match.
 */
const groupOf = (match: Option.Option<RegExpMatchArray>, group: string) => {
  return Option.flatMap(match, ({ groups }) => {
    return Option.fromUndefinedOr(groups?.[group]);
  });
};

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
 * What ended a run, in the engine's words: its assertion or fatal error,
 * or the signal where it names neither; none for a run that did not crash.
 */
const causeOf = (log: string) => {
  return pipe(
    groupOf(String.match(log, FATAL_ERROR), 'cause'),
    Option.orElse(() => {
      return groupOf(String.match(log, CRITICAL_ERROR), 'cause');
    }),
    Option.map((cause) => {
      return pipe(cause, String.trim, String.split(/\s*\n/u));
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
  return Option.map(causeOf(log), (cause) => {
    const frame = Option.map(groupOf(String.match(log, STAGE_FRAME), 'frame'), (name) => {
      return `at ${name}`;
    });

    return AutomationTestsCrashed.make({
      message: Array.join([`The Automation tests crashed ${momentOf(log)}:`, ...cause, ...Option.toArray(frame), `No report was written; the run’s log: ${file}`], '\n'),
    });
  });
};
