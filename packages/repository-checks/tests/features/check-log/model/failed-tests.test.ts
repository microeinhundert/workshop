import { assert, describe, it } from '@effect/vitest';
import { Array, Option } from 'effect';

import { failedTasksIn, type FailureKind } from '#src/features/check-log/model/failed-tests.ts';
import { checkLog, failedTests, red } from '#tests/helpers/check-logs.ts';

/**
 * What the log of a failed suite with these lines tells of it.
 */
const suiteWith = (lines: readonly string[]) => {
  return failedTasksIn(
    checkLog([
      {
        folder: 'packages/kit',
        lines,
        task: '@house/kit#test',
      },
    ]),
  );
};

/**
 * The words of an error, as Vitest prints them, and what they tell.
 */
interface PrintedError {
  readonly error: readonly string[];
  readonly kind: FailureKind;
  readonly name: string;
  readonly reason: string;
}

/**
 * What a test ends with: each limit in the words it has in a log, and assertions that quote such words.
 */
const ERRORS: readonly PrintedError[] = [
  {
    error: ['TestTimeoutError: Test timed out in 5000ms.'],
    kind: 'vitest-limit',
    name: 'the limit of a test',
    reason: 'TestTimeoutError: Test timed out in 5000ms.',
  },
  {
    error: ['HookTimeoutError: Hook timed out in 10000ms.'],
    kind: 'vitest-limit',
    name: 'the limit of a hook',
    reason: 'HookTimeoutError: Hook timed out in 10000ms.',
  },
  {
    error: ['TestTimeoutError: ', 'Click to debug the error in Storybook', '', 'Test timed out in 15000ms.'],
    kind: 'vitest-limit',
    name: 'the limit of a story, named further down',
    reason: 'Test timed out in 15000ms.',
  },
  {
    error: ['TestTimeoutError: Test timed out in 5000ms while waiting for the page.'],
    kind: 'vitest-limit',
    name: 'the limit of a test that says what it waited for',
    reason: 'TestTimeoutError: Test timed out in 5000ms while waiting for the page.',
  },
  {
    error: ['StageNeverReady: The Stage did not get ready within 4s of its start.'],
    kind: 'other',
    name: 'an error of the code a test asks about, which names a time',
    reason: 'StageNeverReady: The Stage did not get ready within 4s of its start.',
  },
  {
    error: ['Unknown Error: the stand-in did not end within 25s of real time'],
    kind: 'code-limit',
    name: 'a wait for a process to end',
    reason: 'Unknown Error: the stand-in did not end within 25s of real time',
  },
  {
    error: ['ProcessUnfinished: had not finished after 15s'],
    kind: 'code-limit',
    name: 'a wait for a process to finish',
    reason: 'ProcessUnfinished: had not finished after 15s',
  },
  {
    error: ['TimeoutError: locator.elementHandle: Timeout 5000ms exceeded.', 'Call log:'],
    kind: 'code-limit',
    name: "a wait of Playwright's",
    reason: 'TimeoutError: locator.elementHandle: Timeout 5000ms exceeded.',
  },
  {
    error: ['WaitTimedOut: http://127.0.0.1:1/: gave up waiting for the page after 15s'],
    kind: 'code-limit',
    name: 'a wait for a page',
    reason: 'WaitTimedOut: http://127.0.0.1:1/: gave up waiting for the page after 15s',
  },
  {
    error: ["AssertionError: expected 'it did not end within 25s' to equal ''"],
    kind: 'other',
    name: 'an assertion that quotes the words of a wait',
    reason: "AssertionError: expected 'it did not end within 25s' to equal ''",
  },
  {
    error: ['AssertionError: expected 1 to equal 2', 'Test timed out in 5000ms.'],
    kind: 'other',
    name: 'an assertion whose text goes on with the words of a limit',
    reason: 'AssertionError: expected 1 to equal 2',
  },
];

describe('failedTasksIn', () => {
  it.each(ERRORS)('tells $name as $kind', ({ error, kind, reason }) => {
    const [task] = suiteWith([failedTests(1), '', ` ${red('FAIL')}  tests/a.test.ts > a > b`, ...error, ' ❯ tests/a.test.ts:3:1']);

    assert.deepStrictEqual(task, {
      folder: 'packages/kit',
      isAccountedFor: true,
      task: '@house/kit#test',
      tests: [
        {
          file: 'tests/a.test.ts',
          kind,
          logged: [],
          name: 'a > b',
          project: Option.none(),
          reason,
        },
      ],
    });
  });

  it('gives tests that share one error its reason each, and tells the Vitest project of each', () => {
    const [task] = suiteWith([failedTests(2), ' FAIL   stories (chromium)  src/a.stories.tsx > one', ' FAIL  |suites| tests/b.test.ts > two > three', 'TestTimeoutError: Test timed out in 5000ms.']);

    assert.deepStrictEqual(task?.tests, [
      {
        file: 'src/a.stories.tsx',
        kind: 'vitest-limit',
        logged: [],
        name: 'one',
        project: Option.some('stories (chromium)'),
        reason: 'TestTimeoutError: Test timed out in 5000ms.',
      },
      {
        file: 'tests/b.test.ts',
        kind: 'vitest-limit',
        logged: [],
        name: 'two > three',
        project: Option.some('|suites|'),
        reason: 'TestTimeoutError: Test timed out in 5000ms.',
      },
    ]);
  });

  it('counts a test that failed twice once, by the failure that is no limit', () => {
    const [task] = suiteWith([failedTests(1), ' FAIL  tests/a.test.ts > a', 'TestTimeoutError: Test timed out in 5000ms.', ' ❯ tests/a.test.ts:3:1', ' FAIL  tests/a.test.ts > a', 'AssertionError: left behind']);

    assert.isTrue(task?.isAccountedFor);
    assert.deepStrictEqual(task.tests, [
      {
        file: 'tests/a.test.ts',
        kind: 'other',
        logged: [],
        name: 'a',
        project: Option.none(),
        reason: 'AssertionError: left behind',
      },
    ]);
  });

  it.each([
    {
      lines: [failedTests(2)],
      name: 'fewer tests are named than Vitest counts',
    },
    {
      lines: [failedTests(1), '⎯⎯⎯⎯⎯⎯ Failed Suites 1 ⎯⎯⎯⎯⎯⎯⎯'],
      name: 'a file did not load',
    },
    {
      lines: [failedTests(1), '⎯⎯⎯⎯⎯⎯ Unhandled Errors ⎯⎯⎯⎯⎯⎯'],
      name: 'an error was thrown outside every test',
    },
    {
      lines: [failedTests(1), '⎯⎯⎯⎯ Unhandled Rejection ⎯⎯⎯⎯⎯'],
      name: 'a promise was rejected outside every test',
    },
    {
      lines: [failedTests(1), 'error during close Error: left behind'],
      name: 'the end of the run failed',
    },
    {
      lines: [failedTests(1), 'ERROR: Coverage for lines (80%) does not meet global threshold (90%)'],
      name: 'the coverage is too low',
    },
    {
      lines: ['Killed'],
      name: 'the run ended before Vitest counted',
    },
  ])('does not account for a task where $name', ({ lines }) => {
    const [task] = suiteWith([...lines, ' FAIL  tests/a.test.ts > a', 'TestTimeoutError: Test timed out in 5000ms.']);

    assert.isFalse(task?.isAccountedFor);
  });

  it('counts a suite whose hook ran into its limit, and a test once for each Vitest project', () => {
    const [task] = suiteWith([
      '⎯⎯⎯⎯⎯⎯ Failed Suites 1 ⎯⎯⎯⎯⎯⎯⎯',
      ' FAIL  tests/a.test.ts > a',
      'HookTimeoutError: Hook timed out in 10000ms.',
      failedTests(2),
      ' FAIL   one  tests/b.test.ts > b',
      ' FAIL   two  tests/b.test.ts > b',
      'TestTimeoutError: Test timed out in 5000ms.',
    ]);

    assert.isTrue(task?.isAccountedFor);
    assert.lengthOf(task.tests, 3);
  });

  it('tells what else a test at its limit logged, but for its interruption, a limit and what other tests logged', () => {
    const [task] = suiteWith([
      'stdout | tests/a.test.ts > a',
      '[00:09:09.560] ERROR (#1): [Error [InterruptError]: All fibers interrupted without error] {',
      '[00:09:09.561] ERROR (#2): ProcessUnfinished: had not finished after 15s',
      '[00:09:09.562] ERROR (#3): Error [PlatformError]: DirectoryNotEmpty: remove (/tmp/a)',
      '',
      'stdout | tests/a.test.ts > another',
      '[00:09:09.563] ERROR (#4): AssertionError: of another',
      failedTests(1),
      ' FAIL  tests/a.test.ts > a',
      'TestTimeoutError: Test timed out in 5000ms.',
    ]);

    assert.deepStrictEqual(task?.tests[0]?.logged, ['PlatformError: DirectoryNotEmpty: remove (/tmp/a)']);
  });

  it('does not account for a task that runs no tests, and keeps the lines of tasks apart', () => {
    const tasks = failedTasksIn(
      checkLog([
        {
          folder: 'packages/kit',
          lines: ['src/a.ts(1,1): error TS2322'],
          task: '@house/kit#typecheck',
        },
        {
          folder: 'packages/kit',
          lines: [failedTests(1), ' FAIL  tests/a.test.ts > a', 'TestTimeoutError: Test timed out in 5000ms.'],
          task: '@house/kit#test',
        },
      ]),
    );

    assert.deepStrictEqual(
      Array.map(tasks, ({ isAccountedFor, task, tests }) => {
        return [task, isAccountedFor, tests.length];
      }),
      [
        ['@house/kit#typecheck', false, 0],
        ['@house/kit#test', true, 1],
      ],
    );
  });

  it('reads the tests of each command of a script, which the runner prints under a heading each', () => {
    const [task] = suiteWith(['Checked 3 files.', '── [@house/first#lint] ──', 'No problems.', '── [@house/kit#test] ──', failedTests(1), ' FAIL  tests/a.test.ts > a', 'AssertionError: left behind']);

    assert.isTrue(task?.isAccountedFor);
    assert.lengthOf(task.tests, 1);
  });

  it('tells no task where the log names none', () => {
    assert.deepStrictEqual(failedTasksIn('npm error Missing script: "check"\n'), []);
  });
});
