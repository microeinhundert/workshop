import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { problemCount } from '#src/features/lint-runs/lib/problem-count.ts';
import { unindented } from '#src/shared/lib/unindented.ts';

/**
 * The escape that starts a colour of a terminal report.
 */
const ESCAPE = String.fromCodePoint(27);

/**
 * A report as Oxlint draws it for a person, whose code frame shows a
 * line that reads like a problem of the format for a coding agent.
 */
const DRAWN = unindented(`

        x eslint(no-var): Unexpected var, use let or const instead.
         ,-[src/report.ts:1:1]
       1 | const sample = unindented(\`
         src/a.ts:1:1: error house(no-loops): No loops.
         : ^^^
         \`----
        help: Replace var with let or const

      Found 2 warnings and 1 error.
      Finished in 7ms on 1 file with 97 rules using 12 threads.
`);

describe('problemCount', () => {
  it.each([
    {
      count: 1,
      format: 'the format for a coding agent',
      report: 'src/a.ts:2:3: error house(no-loops): No loops.\n',
    },
    {
      count: 3,
      format: 'the format for a coding agent, a warning and a path with a space among them',
      report: 'src/a.ts:2:3: error house(no-loops): No loops.\nsrc/b c.ts:4:1: warning eslint(no-debugger): No debugger.\nsrc/d.ts:1:1: advice eslint(curly): Braces.\n',
    },
    {
      count: 3,
      format: 'the drawn format',
      report: '\nFound 2 warnings and 1 error.\nFinished in 7ms on 1 file with 97 rules using 12 threads.\n',
    },
    {
      count: 2,
      format: 'the drawn format in colour',
      report: `${ESCAPE}[31mFound 1 warning and 1 error.${ESCAPE}[0m\nFinished in 7ms on 1 file with 97 rules using 12 threads.\n`,
    },
    {
      count: 3,
      format: 'the drawn format, by its totals, though its code frame shows a line of the other one',
      report: DRAWN,
    },
  ])('counts the problems of a report in $format', ({ count, report }) => {
    assert.deepStrictEqual(problemCount(report), Option.some(count));
  });

  it.each([
    {
      report: '',
      what: 'an empty report, which says nothing without the exit code',
    },
    {
      report: 'Failed to load configuration file\n',
      what: 'the message of an Oxlint that could not run',
    },
  ])('gives none for $what', ({ report }) => {
    assert.deepStrictEqual(problemCount(report), Option.none());
  });
});
