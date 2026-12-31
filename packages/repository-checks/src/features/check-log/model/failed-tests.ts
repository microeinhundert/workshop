import { stripVTControlCharacters } from 'node:util';

import { Array, flow, Function, Match, Number, Option, pipe, Record, Result, String } from 'effect';

import { isCodeLimit, isVitestLimit } from '#src/features/check-log/model/limits.ts';
import { loggedErrors } from '#src/features/check-log/model/logged-errors.ts';

/**
 * Why a test failed: it ran into the limit Vitest gives it or its hook, into
 * one the code sets itself for something it waits for, or for another reason.
 */
export type FailureKind = 'code-limit' | 'other' | 'vitest-limit';

/**
 * A test that failed: its file, below its package's folder, its name, its Vitest project where the package has several,
 * the first line of its error, and, where that is a limit, the other errors it logged.
 */
export interface FailedTest {
  readonly file: string;
  readonly kind: FailureKind;
  readonly logged: readonly string[];
  readonly name: string;
  readonly project: Option.Option<string>;
  readonly reason: string;
}

/**
 * A task of the root check that failed, by the runner's name for it (`<package>#<script>`): its package's folder from
 * the repository's, the tests the log names, and whether they are all that failed in it.
 */
export interface FailedTask {
  readonly folder: string;
  readonly isAccountedFor: boolean;
  readonly task: string;
  readonly tests: readonly FailedTest[];
}

/**
 * The control characters a terminal's commands leave, but for the ends of lines and the tabs.
 */
const CONTROLS = /[^\P{C}\n\t]/gu;

/**
 * A line of the runner's details of its last run (`vp run --last-details`), which the root check
 * ends with: a script that failed, and its package's folder from the root, none for the root's own.
 */
const FAILED_TASK = /^\s*\[\d+\] (?<task>\S+#\S+): (?:~\/(?<folder>[^$\s]+))?\$ .*✗ \(exit code: \d+\)/u;

/**
 * The line over what a task wrote, which the runner holds back until the task has ended.
 */
const HEADING = /^── \[\S+#\S+\] ──$/u;

/**
 * The line that names a failed test, with the name of its Vitest project where the
 * package has several: between two spaces on a coloured ground, or between bars.
 */
const FAILED_TEST = /^\s*FAIL\s+(?:(?<project>\|[^|]+\||\S.*?(?=\s\s))\s+)?(?<file>\S+) > (?<name>\S.*?)\s*$/u;

/**
 * Vitest's count over the errors of what failed: the tests, and the
 * suites, which a hook of theirs or a file that does not load fails.
 */
const FAILED_COUNT = /⎯ Failed (?:Suites|Tests) (?<count>\d+) ⎯/u;

/**
 * What fails a run beside its tests and suites: every other heading of Vitest's, such
 * as `Unhandled Errors`, its count of errors, and an error it meets while it ends.
 */
const BEYOND_TESTS = /⎯ (?!Failed (?:Suites|Tests) )[A-Z][\w ]*⎯|^\s*Errors\s+\d|^ERROR: |^error during close\b/u;

/**
 * The start of Vitest's error for a limit, whose words may follow further down.
 */
const VITEST_ERROR = /^\w*TimeoutError:/u;

/**
 * The end of what Vitest says of an error: where it was thrown, or the rule under it.
 */
const ERROR_END = /^\s*(?:❯|⎯)/u;

/**
 * The part of a match with the name.
 */
const partOf = (text: string, pattern: RegExp, name: string) => {
  return pipe(
    String.match(text, pattern),
    Option.flatMapNullishOr(({ groups }) => {
      return groups?.[name];
    }),
  );
};

/**
 * What kind of failure an error's first line tells of.
 */
const kindOf = (reason: string) => {
  return Match.value(reason).pipe(Match.withReturnType<FailureKind>(), Match.when(isVitestLimit, Function.constant('vitest-limit')), Match.when(isCodeLimit, Function.constant('code-limit')), Match.orElse(Function.constant('other')));
};

/**
 * The line of the error that follows which says what went wrong: its first, but for a limit of Vitest's.
 */
const reasonIn = (lines: readonly string[]) => {
  const said = pipe(
    lines,
    Array.dropWhile((line) => {
      return FAILED_TEST.test(line);
    }),
    Array.takeWhile((line) => {
      return !ERROR_END.test(line);
    }),
    Array.filterMap(flow(String.trim, Result.liftPredicate(String.isNonEmpty, Function.identity))),
  );

  const first = Option.getOrElse(Array.head(said), Function.constant(''));

  if (!VITEST_ERROR.test(first)) {
    return first;
  }

  // A story's error says where to look at it before it says what went wrong.
  return Option.getOrElse(Array.findFirst(said, isVitestLimit), Function.constant(first));
};

/**
 * What a test at a limit logged beside it. Another failure is in the log already, as the error Vitest names.
 */
const loggedBeside = (kind: FailureKind, lines: readonly string[], test: string) => {
  return Match.value(kind).pipe(
    Match.when('other', Array.empty<string>),
    Match.orElse(() => {
      return loggedErrors(lines, test);
    }),
  );
};

/**
 * The failed tests a task's lines name. Tests that failed alike stand in a row over the one error they share.
 */
const testsIn = (lines: readonly string[]): readonly FailedTest[] => {
  return Array.getSomes(
    Array.map(lines, (line, index) => {
      return Option.map(Option.all([partOf(line, FAILED_TEST, 'file'), partOf(line, FAILED_TEST, 'name')]), ([file, name]) => {
        const reason = reasonIn(Array.drop(lines, index));
        const kind = kindOf(reason);

        return {
          file,
          kind,
          logged: loggedBeside(kind, lines, `${file} > ${name}`),
          name,
          project: partOf(line, FAILED_TEST, 'project'),
          reason,
        };
      });
    }),
  );
};

/**
 * What one test is told from another by.
 */
const identityOf = ({ file, name, project }: FailedTest) => {
  return `${Option.getOrElse(project, Function.constant(''))} ${file} > ${name}`;
};

/**
 * A test once, though it failed twice, in itself and in its hook: with a reason that is no limit, where it has one.
 */
const onceEach = (tests: readonly FailedTest[]): readonly FailedTest[] => {
  return pipe(
    Array.groupBy(tests, identityOf),
    Record.values,
    Array.map((failures) => {
      return Option.getOrElse(
        Array.findFirst(failures, ({ kind }) => {
          return kind === 'other';
        }),
        () => {
          return Array.headNonEmpty(failures);
        },
      );
    }),
  );
};

/**
 * The lines a task wrote: those under each of its headings, up to
 * the next one. The runner writes one for each command of a script.
 */
const linesOf = (log: readonly string[], task: string): readonly string[] => {
  const [, lines] = Array.mapAccum(log, false, (isOfTask, line) => {
    if (HEADING.test(line)) {
      return [line === `── [${task}] ──`, Option.none<string>()];
    }

    return [isOfTask, isOfTask ? Option.some(line) : Option.none<string>()];
  });

  return Array.getSomes(lines);
};

/**
 * What a failed task's lines tell.
 */
const taskIn = (log: readonly string[], task: string, folder: string): FailedTask => {
  const lines = linesOf(log, task);
  const tests = onceEach(testsIn(lines));

  const counts = Array.getSomes(
    Array.map(lines, (line) => {
      return Option.flatMap(partOf(line, FAILED_COUNT, 'count'), Number.parse);
    }),
  );

  const isMore = Array.some(lines, (line) => {
    return BEYOND_TESTS.test(line);
  });

  return {
    folder,
    isAccountedFor: !isMore && Array.isReadonlyArrayNonEmpty(counts) && Number.sumAll(counts) === tests.length,
    task,
    tests,
  };
};

/**
 * The tasks that failed in the log of a root check, none where it does not say which.
 */
export const failedTasksIn = (log: string): readonly FailedTask[] => {
  const plain = String.replaceAll(stripVTControlCharacters(log), CONTROLS, '');
  const lines = String.split(plain, '\n');

  return Array.getSomes(
    Array.map(lines, (line) => {
      return Option.map(partOf(line, FAILED_TASK, 'task'), (task) => {
        return taskIn(lines, task, Option.getOrElse(partOf(line, FAILED_TASK, 'folder'), Function.constant('.')));
      });
    }),
  );
};
