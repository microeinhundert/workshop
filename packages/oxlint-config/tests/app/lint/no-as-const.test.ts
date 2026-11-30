import { noAsConst } from '#src/app/lint/no-as-const.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'asConst',
};

/**
 * The diagnostic a rejected call argument reports: it names the type-argument form.
 */
const ARGUMENT_ERROR = {
  messageId: 'asConstArgument',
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
    {
      code: "const answer = Function.constant('x' as const);",
      errors: [ARGUMENT_ERROR],
      name: 'a call argument',
    },
  ],
  valid: [
    'const FIELDS = { name: NameSchema } as const satisfies { readonly [Key in Field]: Schema.Top };',
    'const pair = Tuple.make(key, value);',
    "const STAGE = 'review';",
    'const user = input as User;',
    'const user = <User>input;',
    'type Pair = readonly [string, number];',
  ],
});
