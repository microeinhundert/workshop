import { noUnknownAssertionType } from '#src/app/lint/no-unknown-assertion-type.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each widened assertion reports.
 */
const UNKNOWN_ERROR = {
  messageId: 'unknownAssertionType',
};

ruleTester.run('studio/no-unknown-assertion-type', noUnknownAssertionType, {
  invalid: [
    {
      code: "import { assert as check } from '@effect/vitest'; check.deepStrictEqual<unknown>(actual, expected);",
      errors: [UNKNOWN_ERROR],
      name: 'an aliased import',
    },
    {
      code: 'assert.deepStrictEqual<unknown>(actual, expected);',
      errors: [UNKNOWN_ERROR],
    },
    {
      code: 'assert.strictEqual<unknown>(decoded, 1);',
      errors: [UNKNOWN_ERROR],
    },
    {
      code: 'assert.include<unknown, string>(list, "a");',
      errors: [UNKNOWN_ERROR],
    },
    {
      code: 'assert.deepStrictEqual<Generation | unknown>(actual, expected);',
      errors: [UNKNOWN_ERROR],
      name: 'a union containing unknown',
    },
    {
      code: 'type Anything = unknown; assert.deepStrictEqual<Anything>(actual, expected);',
      errors: [UNKNOWN_ERROR],
      name: 'a local alias of unknown',
    },
    {
      code: 'type Anything = (Generation | unknown); type Wide = Anything; assert.strictEqual<Wide>(decoded, 1);',
      errors: [UNKNOWN_ERROR],
      name: 'an alias chain ending in a union with unknown',
    },
    {
      code: 'assert.deepStrictEqual<Readonly<unknown>>(actual, expected);',
      errors: [UNKNOWN_ERROR],
      name: 'unknown inside a transparent wrapper',
    },
  ],
  valid: [
    'type Known = Generation; assert.deepStrictEqual<Known>(actual, expected);',
    'function check<Anything>() { type Value = unknown; } assert.deepStrictEqual<Value>(actual, expected);',
    'assert.deepStrictEqual(actual, expected);',
    'assert.deepStrictEqual<Generation>(actual, expected);',
    'expect.equal<unknown>(actual, expected);',
    'const decode = Schema.decodeUnknownSync<unknown>(schema);',
  ],
});
