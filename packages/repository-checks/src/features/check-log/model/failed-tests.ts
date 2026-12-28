import { stripVTControlCharacters } from 'node:util';

import { Array, flow, Function, Match, Option, pipe, Record, Result, String } from 'effect';

/**
 * Why a test failed: it ran into the limit Vitest gives it or its hook, into one the code sets itself for something it
 * waits for, or for another reason.
 */
export type FailureKind = 'code-limit' | 'other' | 'vitest-limit';

/**
 * A test that failed: its file, below its package's folder, its name, and the first line of its error.
 */
export interface FailedTest {
  readonly file: string;
  readonly kind: FailureKind;
  readonly name: string;
  readonly reason: string;
}

/**
 * A task of the root check that failed, by Turborepo's name for it (`<package>#<task>`): its package's folder, the
 * tests the log names, and whether they are all that failed in it.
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
 * Turborepo's list of the tasks that failed, at the end of its run.
 */
const FAILED_TASKS = /^\s*Failed:\s+(?<tasks>\S.*)$/mu;

/**
 * The line that names a failed test, with the name of its Vitest project where the package has several.
 */
const FAILED_TEST = /^\s*FAIL\s+(?:\S.*?\s{2,})?(?<file>\S+) > (?<name>\S.*?)\s*$/u;

/**
 * Vitest's count of the failed tests, over their errors.
 */
const TEST_COUNT = /⎯ Failed Tests (?<count>\d+) ⎯/u;

/**
 * What fails a run and is no test: a file that does not load, and an error outside every test.
 */
const BEYOND_TESTS = /⎯ (?:Failed Suites|Unhandled \w+)|^\s*Errors\s+\d/u;

/**
 * Vitest's words for a test or a hook that ran into its limit.
 */
const VITEST_LIMIT = /^(?:\w*TimeoutError: )?(?:Test|Hook) timed out in \d+ms\.?$/u;

/**
 * The start of such an error, whose words may follow further down.
 */
const VITEST_ERROR = /^\w*TimeoutError:/u;

/**
 * The words of the repository's own waits that gave up: after a time, and not of an assertion that compares.
 */
const CODE_LIMIT = /^(?!AssertionError).*\b(?:did not end within|gave up waiting\b.* after|had not finished after|not .{1,60} within) \d[\d.]*\s?(?:ms|s|m|min|minutes?|seconds?)\b/u;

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
 * Whether an error is Vitest's own limit.
 */
const isVitestLimit = (reason: string) => {
  return VITEST_LIMIT.test(reason);
};

/**
 * Whether an error is a wait of the repository's code that gave up.
 */
const isCodeLimit = (reason: string) => {
  return CODE_LIMIT.test(reason);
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
 * The failed tests a task's lines name. Tests that failed alike stand in a row over the one error they share.
 */
const testsIn = (lines: readonly string[]): readonly FailedTest[] => {
  return Array.getSomes(
    Array.map(lines, (line, index) => {
      return Option.map(Option.all([partOf(line, FAILED_TEST, 'file'), partOf(line, FAILED_TEST, 'name')]), ([file, name]) => {
        const reason = reasonIn(Array.drop(lines, index));

        return {
          file,
          kind: kindOf(reason),
          name,
          reason,
        };
      });
    }),
  );
};

/**
 * What one test is told from another by.
 */
const identityOf = ({ file, name }: FailedTest) => {
  return `${file} > ${name}`;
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
 * The lines a task wrote, without its name before each.
 */
const linesOf = (log: readonly string[], task: string) => {
  const lead = `${String.replace(task, '#', ':')}: `;

  return Array.filterMap(log, (line) => {
    if (!String.startsWith(line, lead)) {
      return Result.failVoid;
    }

    return Result.succeed(pipe(line, String.slice(lead.length)));
  });
};

/**
 * The folder Turborepo ran the failed task in.
 */
const folderOf = (log: readonly string[], task: string) => {
  return pipe(
    log,
    Array.findFirst((line) => {
      return String.startsWith(line, `${task}: `) && String.includes(line, ' command (');
    }),
    Option.flatMap((line) => {
      return partOf(line, / command \((?<folder>[^)]+)\)/u, 'folder');
    }),
    Option.getOrElse(Function.constant('.')),
  );
};

/**
 * What a failed task's lines tell.
 */
const taskIn = (log: readonly string[], task: string): FailedTask => {
  const lines = linesOf(log, task);
  const tests = onceEach(testsIn(lines));

  const counts = Array.getSomes(
    Array.map(lines, (line) => {
      return partOf(line, TEST_COUNT, 'count');
    }),
  );

  const isMore = Array.some(lines, (line) => {
    return BEYOND_TESTS.test(line);
  });

  return {
    folder: folderOf(log, task),
    isAccountedFor: !isMore && Array.join(counts, ' ') === `${tests.length}`,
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

  const tasks = pipe(partOf(plain, FAILED_TASKS, 'tasks'), Option.map(String.split(',')), Option.getOrElse(Array.empty<string>), Array.map(String.trim));

  return Array.map(tasks, (task) => {
    return taskIn(lines, task);
  });
};
