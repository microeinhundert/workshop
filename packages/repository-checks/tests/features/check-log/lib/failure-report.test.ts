import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Option } from 'effect';

import { failureReport } from '#src/features/check-log/lib/failure-report.ts';
import { checkLog, failedTests } from '#tests/helpers/check-logs.ts';

/**
 * A suite that failed at a limit of Vitest's and at one of the code.
 */
const LIMITED = {
  folder: '/repo/packages/kit',
  lines: [failedTests(2), ' FAIL  tests/a.test.ts > a', 'TestTimeoutError: Test timed out in 5000ms.', ' FAIL  tests/b.test.ts > b', 'ProcessUnfinished: had not finished after 15s'],
  task: '@house/kit#test',
};

/**
 * A type check that failed.
 */
const UNTYPED = {
  folder: '/repo/packages/kit',
  lines: ['src/a.ts(1,1): error TS2322'],
  task: '@house/kit#typecheck',
};

/**
 * The report on a check in `/repo` on 12 cores.
 */
const reportOn = (log: string, samples = 'load averages: 66.40 1.00 1.00') => {
  return failureReport({
    cores: 12,
    log,
    root: '/repo',
    samples,
  });
};

describe('failureReport', () => {
  it('says that limits are all that failed, names each test and its limit, and how to run them alone', () => {
    assert.deepStrictEqual(
      reportOn(checkLog([LIMITED])),
      Option.some(
        unindent`
          Every failure is a time limit (2 tests: 1 by Vitest's, 1 by one the code sets itself). Nothing else failed.
          The load while it ran: 66 on average and 66 at most, on 12 cores. The machine was overloaded, which can end a test that is sound.
          @house/kit#test
            tests/a.test.ts
              - a (Vitest's limit: TestTimeoutError: Test timed out in 5000ms.)
            tests/b.test.ts
              - b (a limit of the code: ProcessUnfinished: had not finished after 15s)
            Alone: (cd packages/kit && npx vp test run tests/a.test.ts tests/b.test.ts)
          The check has failed all the same. Run each of these alone: what fails alone too hangs or does too much, and is a fault.
        `,
      ),
    );
  });

  it('does not say so where a task failed that names no test', () => {
    const report = Option.getOrThrow(reportOn(checkLog([LIMITED, UNTYPED])));

    assert.include(report, 'Not every failure is a time limit: 2 of 2 tests ran into one');
    assert.include(report, '@house/kit#typecheck\n  Something else failed here, which the log says.');
  });

  it('names a test that failed for another reason as such', () => {
    const report = Option.getOrThrow(
      reportOn(
        checkLog([
          LIMITED,
          {
            folder: '/repo/packages/site',
            lines: [failedTests(1), ' FAIL  tests/c.test.ts > c', 'AssertionError: expected 1 to equal 2'],
            task: '@house/site#test',
          },
        ]),
      ),
    );

    assert.include(report, 'Not every failure is a time limit: 2 of 3 tests ran into one');
    assert.include(report, '    - c (no limit: AssertionError: expected 1 to equal 2)');
  });

  it('says that a test at its limit logged another error, which may be a fault', () => {
    const report = Option.getOrThrow(
      reportOn(
        checkLog([
          {
            folder: '/repo/packages/kit',
            lines: ['stdout | tests/a.test.ts > a', '[00:09:09.560] ERROR (#1): AssertionError: left behind', failedTests(1), ' FAIL   suites  tests/a.test.ts > a', 'TestTimeoutError: Test timed out in 5000ms.'],
            task: '@house/kit#test',
          },
        ]),
      ),
    );

    assert.include(report, 'but 1 of them logged another error too, named below.');
    assert.include(report, '- [suites] a (');
    assert.include(report, '      It logged too: AssertionError: left behind');
  });

  it.each([
    {
      file: 'tests/a.model-checks.test.ts',
      flags: '--config model-checks.config.ts',
      task: 'test:model-checks',
    },
    {
      file: 'tests/a.every-page.test.ts',
      flags: '--config every-page.config.ts',
      task: 'test:every-page',
    },
  ])('runs the files of $task alone with the flags that find them', ({ file, flags, task }) => {
    const report = Option.getOrThrow(
      reportOn(
        checkLog([
          {
            folder: '/repo/packages/kit',
            lines: [failedTests(1), ` FAIL  ${file} > a`, 'TestTimeoutError: Test timed out in 5000ms.'],
            task: `@house/kit#${task}`,
          },
        ]),
      ),
    );

    assert.include(report, `(cd packages/kit && npx vp test run ${flags} ${file})`);
  });

  it.each([
    {
      name: 'had room',
      said: 'The machine had room, so a limit that was reached points to the test.',
      samples: 'load averages: 4.00 1.00 1.00',
    },
    {
      name: 'was overloaded for a while',
      said: '11 on average and 20 at most, on 12 cores. The machine was overloaded for a part of it',
      samples: 'load averages: 2.00 1.00 1.00\nload averages: 20.00 1.00 1.00',
    },
    {
      name: 'is not known to have been loaded',
      said: 'The load while it ran is not known.',
      samples: '',
    },
  ])('says that the machine $name', ({ said, samples }) => {
    assert.include(Option.getOrThrow(reportOn(checkLog([LIMITED]), samples)), said);
  });

  it('says nothing where no test ran into a limit', () => {
    assert.deepStrictEqual(reportOn(checkLog([UNTYPED])), Option.none());
  });
});
