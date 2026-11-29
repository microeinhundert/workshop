import { noChainedTypeAssertions } from '#src/app/lint/no-chained-type-assertions.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'chained',
};

ruleTester.run('studio/no-chained-type-assertions', noChainedTypeAssertions, {
  invalid: [
    {
      code: 'const value = input as unknown as User;',
      errors: [ERROR],
      name: 'as chain',
    },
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
    {
      code: 'const value = (input as unknown)! as User;',
      errors: [ERROR],
      name: 'a chain through a non-null assertion',
    },
    {
      code: 'const value = (input as unknown satisfies unknown) as User;',
      errors: [ERROR],
      name: 'a chain through satisfies',
    },
  ],
  valid: ['const value = (input as User)!;', 'const value = input satisfies User;', 'const value = input as User;', 'const value = (input as User);', 'const value = ({ id: 1 } as const) as const;'],
});
