import { Array, Option, pipe, String, Tuple } from 'effect';

import { isCodeLimit, isVitestLimit } from '#src/features/check-log/model/limits.ts';

/**
 * The heading Vitest puts over what a test printed: `stdout | <file> > <name>`.
 */
const PRINTED = /^std(?:out|err) \| /u;

/**
 * An error Effect logged, without its time, its fiber and the brackets round it, as in
 * `[00:09:09.560] ERROR (#12): [Error [InterruptError]: All fibers interrupted without error] {`.
 */
const LOGGED_ERROR = /^\[[\d:.]+\] ERROR \(#\d+\): \[?(?<error>.+?)\]?(?: \{)?$/u;

/**
 * An error's name as Node writes it where it is not the class's own: `Error [PlatformError]: `.
 */
const NAMED_ERROR = /^Error \[(?<name>\w+)\]: /u;

/**
 * What a test that its limit ended logs in any case: its fibers were interrupted.
 */
const INTERRUPTED = 'InterruptError: ';

/**
 * Whether an error is neither a limit nor what every limit brings with it.
 */
const isOther = (error: string) => {
  if (String.startsWith(error, INTERRUPTED)) {
    return false;
  }

  return !isVitestLimit(error) && !isCodeLimit(error);
};

/**
 * The error a line logs, unless it is a limit or what every limit brings with it.
 */
const errorIn = (line: string) => {
  return pipe(
    String.match(line, LOGGED_ERROR),
    Option.flatMapNullishOr(({ groups }) => {
      return groups?.error;
    }),
    Option.map(String.replace(NAMED_ERROR, '$<name>: ')),
    Option.filter(isOther),
  );
};

/**
 * The lines a test printed, wherever they stand among those of the others.
 */
const printedBy = (lines: readonly string[], test: string) => {
  const [, printed] = Array.mapAccum(lines, false, (isOwn: boolean, line) => {
    const isStillOwn = PRINTED.test(line) ? String.endsWith(line, test) : isOwn;

    return Tuple.make(isStillOwn, isStillOwn ? Option.some(line) : Option.none<string>());
  });

  return Array.getSomes(printed);
};

/**
 * The errors a failed test logged beside the one Vitest names for it. `@effect/vitest` hands on one failure of a test
 * alone, and what fails once the limit has ended the test reaches the log only.
 */
export const loggedErrors = (lines: readonly string[], test: string): readonly string[] => {
  return pipe(printedBy(lines, test), Array.map(errorIn), Array.getSomes, Array.dedupe);
};
