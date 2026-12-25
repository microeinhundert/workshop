import { Array } from 'effect';

import { noExpectedFailure } from '#src/app/lint/no-expected-failure.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The code the rule rejects, one report each.
 */
const EXPECTED_FAILURES = [
  "import { it } from '@effect/vitest'; it.fails('reads the last page', () => { check(); });",
  "import { it } from '@effect/vitest'; it.live.fails('reads the last page', () => read);",
  "import { it as test } from '@effect/vitest'; test.effect.fails('reads the last page', () => read);",
  "import * as Vitest from '@effect/vitest'; Vitest.it.effect.fails('reads the last page', () => read);",
  "import { effect } from '@effect/vitest'; effect.fails('reads the last page', () => read);",
  "import { it } from '@effect/vitest'; it.fails.each([1, 2])('reads page %d', (page) => { check(page); });",
  "import { it } from '@effect/vitest'; it.concurrent.fails('reads the last page', () => { check(); });",
  "import { layer } from '@effect/vitest'; layer(Pages)('Pages', (pageIt) => { pageIt.effect.fails('reads the last page', () => read); });",
  "import { test } from 'vite-plus/test'; test.fails('reads the last page', () => { check(); });",
  "import { it } from 'vitest'; it.fails('reads the last page', () => { check(); });",
];

ruleTester.run('house/no-expected-failure', noExpectedFailure, {
  invalid: [
    ...Array.map(EXPECTED_FAILURES, (code) => {
      return {
        code,
        errors: [
          {
            messageId: 'expectedFailure',
          },
        ],
      };
    }),
    {
      code: "import { it } from '@effect/vitest'; it.effect.fails('reads the last page', () => read);",
      errors: [
        {
          message:
            'A test expected to fail logs its failure as an `ERROR` in a run that passes, and holds as long as any part of the case still fails. Assert what the code does today, with a comment that says what is wrong and names its issue: the test then fails as soon as the bug is fixed.',
        },
      ],
      name: 'the message whole',
    },
  ],
  valid: [
    "import { it } from '@effect/vitest'; it.effect('fails for a page that is not there', () => read);",
    "import { it } from '@effect/vitest'; it.effect.skip('reads the last page', () => read);",
    {
      code: "import { it } from '@effect/vitest'; it.each(rows)('reads $page', (row) => { check(row.fails); });",
      name: 'a field of a row that says what it expects',
    },
    {
      code: "import { it } from './runner.ts'; it.fails('reads the last page', () => { check(); });",
      name: 'a function of another module of that name',
    },
  ],
});
