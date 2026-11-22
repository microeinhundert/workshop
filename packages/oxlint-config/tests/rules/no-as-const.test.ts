import { ruleTester } from '#src/rule-tester.ts';
import { noAsConst } from '#src/rules/no-as-const.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'asConst',
};

ruleTester.run('studio/no-as-const', noAsConst, {
  invalid: [
    {
      code: 'const pair = [key, value] as const;',
      errors: [ERROR],
    },
    {
      code: "const deleted = { status: 'Deleted' as const };",
      errors: [ERROR],
    },
    {
      code: "const STAGE = 'review' as const;",
      errors: [ERROR],
    },
  ],
  valid: ['const pair = Tuple.make(key, value);', "const STAGE = 'review';", 'const user = input as User;', 'type Pair = readonly [string, number];'],
});
