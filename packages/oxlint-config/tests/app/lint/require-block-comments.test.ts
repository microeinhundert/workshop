import { describe } from '@effect/vitest';

import { requireBlockComments } from '#src/app/lint/require-block-comments.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

describe('studio/require-block-comments', () => {
  describe('accepts declarations documented with a multiline block comment', () => {
    ruleTester.run('studio/require-block-comments', requireBlockComments, {
      invalid: [],
      valid: [
        '/**\n * Answer.\n */\nexport const ANSWER = 42;',
        '/**\n * Doubles.\n */\nconst double = (value: number) => {\n  return value * 2;\n};',
        '/**\n * A point.\n */\nexport interface Point {\n  readonly x: number;\n}',
        '/**\n * A pair.\n */\ntype Pair = readonly [string, string];',
        '/**\n * A counter.\n */\nexport class Counter {}',
        '/**\n * A color.\n */\nenum Color {\n  Red,\n}',
        '/**\n * Runs.\n */\nconst run = () => {\n  const total = 1;\n  /**\n   * Adds one.\n   */\n  const next = () => {\n    return total + 1;\n  };\n  return next;\n};',
      ],
    });
  });

  describe('reports undocumented functions, constants, classes, interfaces, type aliases and enums', () => {
    ruleTester.run('studio/require-block-comments', requireBlockComments, {
      invalid: [
        {
          code: 'export const ANSWER = 42;',
          errors: [
            {
              messageId: 'missing',
            },
          ],
        },
        {
          code: 'const double = (value: number) => {\n  return value * 2;\n};',
          errors: [
            {
              messageId: 'missing',
            },
          ],
        },
        {
          code: 'export interface Point {\n  readonly x: number;\n}',
          errors: [
            {
              messageId: 'missing',
            },
          ],
        },
        {
          code: 'type Pair = readonly [string, string];',
          errors: [
            {
              messageId: 'missing',
            },
          ],
        },
        {
          code: 'export class Counter {}',
          errors: [
            {
              messageId: 'missing',
            },
          ],
        },
        {
          code: 'enum Color {\n  Red,\n}',
          errors: [
            {
              messageId: 'missing',
            },
          ],
        },
        {
          code: '/** A point. */\ninterface Point {\n  readonly x: number;\n}',
          errors: [
            {
              messageId: 'missing',
            },
          ],
        },
      ],
      valid: [],
    });
  });
});
