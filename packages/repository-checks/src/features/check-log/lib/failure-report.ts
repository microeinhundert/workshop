import { Array, Function, Match, Number, Option, pipe, Record, String } from 'effect';

import { type FailedTask, failedTasksIn, type FailedTest, type FailureKind } from '#src/features/check-log/model/failed-tests.ts';
import { loadIn } from '#src/features/check-log/model/machine-load.ts';

/**
 * What a root check left behind: the text of its log, the lines of `uptime` taken while it ran, how many cores the
 * machine has, and the repository's folder.
 */
interface CheckRun {
  readonly cores: number;
  readonly log: string;
  readonly root: string;
  readonly samples: string;
}

/**
 * A number of tests in words.
 */
const testCount = (count: number) => {
  if (count === 1) {
    return '1 test';
  }

  return `${count} tests`;
};

/**
 * How many of the tests failed so.
 */
const countOf = (tests: readonly FailedTest[], kind: FailureKind) => {
  return Array.countBy(tests, (test) => {
    return test.kind === kind;
  });
};

/**
 * The first line: whether limits are all that failed, and of which kind they are.
 */
const verdictOf = (tasks: readonly FailedTask[]) => {
  const tests = Array.flatMap(tasks, ({ tests: failed }) => {
    return failed;
  });

  const ofVitest = countOf(tests, 'vitest-limit');
  const ofCode = countOf(tests, 'code-limit');
  const limits = ofVitest + ofCode;
  const kinds = `${ofVitest} by Vitest's, ${ofCode} by one the code sets itself`;

  if (
    Array.every(tasks, ({ isAccountedFor }) => {
      return isAccountedFor;
    }) &&
    limits === tests.length
  ) {
    return `Every failure is a time limit (${testCount(limits)}: ${kinds}). Nothing else failed.`;
  }

  return `Not every failure is a time limit: ${limits} of ${testCount(tests.length)} ran into one (${kinds}).`;
};

/**
 * The line on the load: how it stood to the cores, and what that says.
 */
const loadLine = (samples: string, cores: number) => {
  return Option.match(loadIn(samples), {
    onNone: Function.constant('The load while it ran is not known.'),
    onSome: ({ average, most }) => {
      const stood = `The load while it ran: ${Number.round(average, 0)} on average and ${Number.round(most, 0)} at most, on ${cores} cores.`;

      if (average <= cores) {
        return `${stood} The machine had room, so a limit that was reached points to the test.`;
      }

      return `${stood} The machine was overloaded, which can end a test that is sound.`;
    },
  });
};

/**
 * The words for a kind of failure.
 */
const kindWords = ({ kind, reason }: FailedTest) => {
  return Match.value(kind).pipe(
    Match.when('code-limit', () => {
      return `a limit of the code: ${reason}`;
    }),
    Match.when('vitest-limit', () => {
      return `Vitest's limit: ${reason}`;
    }),
    Match.when('other', () => {
      return `no limit: ${reason}`;
    }),
    Match.exhaustive,
  );
};

/**
 * The lines on a task: each test under its file, and the command that runs those files alone.
 */
const taskLines = ({ folder, isAccountedFor, task, tests }: FailedTask, root: string) => {
  const files = Array.groupBy(tests, ({ file }) => {
    return file;
  });

  const named = pipe(
    Record.toEntries(files),
    Array.flatMap(([file, failed]) => {
      return [
        `  ${file}`,
        ...Array.map(failed, (test) => {
          return `    - ${test.name} (${kindWords(test)})`;
        }),
      ];
    }),
  );

  const place = pipe(folder, String.replace(`${root}/`, ''));
  const alone = Array.isReadonlyArrayEmpty(tests) ? [] : [`  Alone: (cd ${place} && npx vp test run ${Array.join(Record.keys(files), ' ')})`];
  const rest = isAccountedFor ? [] : ['  Something else failed here, which the log says.'];

  return [task, ...named, ...alone, ...rest];
};

/**
 * What an agent reads after a root check failed: whether time limits are all that failed, how loaded the machine was,
 * and each test with what ended it. None where no test ran into a limit, or the log does not say which tasks failed:
 * the end of the log says the rest.
 */
export const failureReport = ({ cores, log, root, samples }: CheckRun): Option.Option<string> => {
  const tasks = failedTasksIn(log);

  const hasLimit = Array.some(tasks, ({ tests }) => {
    return Array.some(tests, ({ kind }) => {
      return kind !== 'other';
    });
  });

  if (!hasLimit) {
    return Option.none();
  }

  const lines = [
    verdictOf(tasks),
    loadLine(samples, cores),
    ...Array.flatMap(tasks, (task) => {
      return taskLines(task, root);
    }),
    'The check has failed all the same. Run each of these alone: what fails alone too hangs or does too much, and is a fault.',
  ];

  return Option.some(Array.join(lines, '\n'));
};
