import { assert, describe, it } from '@effect/vitest';

import { requireBlockComments } from '#src/app/lint/require-block-comments.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

describe('house/require-block-comments', () => {
  it('describes itself as a suggestion', () => {
    assert.strictEqual(requireBlockComments.meta?.type, 'suggestion');
    assert.isString(requireBlockComments.meta?.docs?.description);
  });

  describe('accepts declarations documented with a multiline block comment', () => {
    ruleTester.run('house/require-block-comments', requireBlockComments, {
      invalid: [],
      valid: [
        '/**\n * Answer.\n */\nexport const ANSWER = 42;',
        '/**\n * Doubles.\n */\nconst double = (value: number) => {\n  return value * 2;\n};',
        '/**\n * A point.\n */\nexport interface Point {\n  readonly x: number;\n}',
        '/**\n * A pair.\n */\ntype Pair = readonly [string, string];',
        '/**\n * A counter.\n */\nexport class Counter {}',
        '/**\n * A color.\n */\nenum Color {\n  Red,\n}',
        '/**\n * Doubles.\n */\nexport default (value: number) => {\n  return value * 2;\n};',
        '/**\n * Doubles.\n */\nexport declare function double(value: number): number;',
        'function double(value: string): string;\n/**\n * Doubles.\n */\nfunction double(value: unknown) {\n  return value;\n}',
        "export default defineConfig({\n  root: '.',\n});",
        '/**\n * Runs.\n */\nconst run = () => {\n  const total = 1;\n  /**\n   * Adds one.\n   */\n  const next = () => {\n    return total + 1;\n  };\n  return next;\n};',
      ],
    });
  });

  describe('reports undocumented functions, constants, classes, interfaces, type aliases and enums', () => {
    ruleTester.run('house/require-block-comments', requireBlockComments, {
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
        {
          code: '/**\n *\n */\ninterface Point {\n  readonly x: number;\n}',
          errors: [
            {
              messageId: 'missing',
            },
          ],
          name: 'an empty block comment',
        },
        {
          code: 'export default (value: number) => {\n  return value * 2;\n};',
          errors: [
            {
              messageId: 'missing',
            },
          ],
          name: 'a default-exported arrow function',
        },
        {
          code: 'export declare function double(value: number): number;',
          errors: [
            {
              messageId: 'missing',
            },
          ],
          name: 'an exported declare function',
        },
        {
          code: '/**\n * Runs.\n */\nconst run = Effect.gen(function* () {\n  const helper = Effect.fnUntracedEager(body);\n  return helper;\n});',
          errors: [
            {
              messageId: 'missing',
            },
          ],
          name: 'a function nested in a generator, built from a named body by a constructor of Effect that starts it at once',
        },
        {
          code: '/**\n * Runs.\n */\nconst run = Effect.gen(function* () {\n  const helper = () => {\n    return 1;\n  };\n  return helper;\n});',
          errors: [
            {
              message: '`const helper = () => {` needs a multiline /** ... */ block comment: every function, class, method, interface, type alias, enum and module-level constant has one, nested functions included.',
            },
          ],
          name: 'a function constant nested in a generator names itself',
        },
      ],
      valid: [],
    });
  });
});
