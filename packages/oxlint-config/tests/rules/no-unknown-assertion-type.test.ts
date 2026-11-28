import { ruleTester } from '#src/rule-tester.ts';
import { noUnknownAssertionType } from '#src/rules/no-unknown-assertion-type.ts';

/**
 * The diagnostic each widened assertion reports.
 */
const UNKNOWN_ERROR = {
  messageId: 'unknownAssertionType',
};

ruleTester.run('studio/no-unknown-assertion-type', noUnknownAssertionType, {
  invalid: [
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
  ],
  valid: ['assert.deepStrictEqual(actual, expected);', 'assert.deepStrictEqual<Generation>(actual, expected);', 'expect.equal<unknown>(actual, expected);', 'const decode = Schema.decodeUnknownSync<unknown>(schema);'],
});
