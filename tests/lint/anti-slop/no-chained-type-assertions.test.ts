import { ruleTester } from '#tests/lint/rule-tester.ts';
import { noChainedTypeAssertionsRule } from '#tooling/lint/anti-slop/rules/no-chained-type-assertions.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = { messageId: 'chained' };

ruleTester.run('anti-slop/no-chained-type-assertions', noChainedTypeAssertionsRule, {
  invalid: [
    { code: 'const value = input as unknown as User;', errors: [ERROR], name: 'as chain' },
    {
      code: 'const value = (input as unknown) as User;',
      errors: [ERROR],
      name: 'parenthesized chain',
    },
    {
      code: 'const value = <User>(<unknown>input);',
      errors: [ERROR],
      name: 'angle-bracket chain',
    },
    {
      code: 'const value = ({ id: 1 } as const) as User;',
      errors: [ERROR],
      name: 'mixed const chain',
    },
  ],
  valid: ['const value = input as User;', 'const value = (input as User);', 'const value = ({ id: 1 } as const) as const;'],
});
