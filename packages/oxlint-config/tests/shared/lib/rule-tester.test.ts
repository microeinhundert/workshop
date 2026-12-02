import { assert, describe, it } from '@effect/vitest';
import { Array, Function } from 'effect';
import { defineRule } from 'vite-plus/lint/plugins';

import { unusedExpectedData } from '#src/shared/lib/rule-tester.ts';

/**
 * A rule whose `plain` message has no placeholder and whose `named` message has one called `name`.
 */
const rule = defineRule({
  create: Function.constant({}),
  meta: {
    messages: {
      named: 'Rename {{ name }}.',
      plain: 'Rename it.',
    },
  },
});

describe('unusedExpectedData', () => {
  it('names data given for a message that has no placeholder', () => {
    const problems = unusedExpectedData(rule, {
      invalid: [
        {
          code: 'a',
          errors: [
            {
              data: {
                name: 'a',
              },
              messageId: 'plain',
            },
          ],
        },
      ],
      valid: [],
    });

    assert.match(Array.join(problems, '\n'), /messageId 'plain'.*name/u);
  });

  it('names a data key the message has no placeholder for', () => {
    const problems = unusedExpectedData(rule, {
      invalid: [
        {
          code: 'a',
          errors: [
            {
              data: {
                name: 'a',
                other: 'b',
              },
              messageId: 'named',
            },
          ],
        },
      ],
      valid: [],
    });

    assert.match(Array.join(problems, '\n'), /: other\./u);
  });

  it('finds nothing in data the message uses, in errors without data and in counted errors', () => {
    const problems = unusedExpectedData(rule, {
      invalid: [
        {
          code: 'a',
          errors: [
            {
              data: {
                name: 'a',
              },
              messageId: 'named',
            },
            {
              messageId: 'plain',
            },
          ],
        },
        {
          code: 'b',
          errors: 2,
        },
      ],
      valid: ['a'],
    });

    assert.deepStrictEqual(problems, []);
  });
});
