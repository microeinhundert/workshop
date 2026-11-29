import { noAsConst } from '#src/app/lint/no-as-const.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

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
    {
      code: 'const pair = <const>[key, value];',
      errors: [ERROR],
      name: 'an angle-bracket const assertion',
    },
  ],
  valid: ['const pair = Tuple.make(key, value);', "const STAGE = 'review';", 'const user = input as User;', 'const user = <User>input;', 'type Pair = readonly [string, number];'],
});
