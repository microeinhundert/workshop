import { noSatisfiesWithoutAsConst } from '#src/app/lint/no-satisfies-without-as-const.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'satisfies',
};

ruleTester.run('studio/no-satisfies-without-as-const', noSatisfiesWithoutAsConst, {
  invalid: [
    {
      code: 'const user = { id: 1 } satisfies User;',
      errors: [ERROR],
      name: 'a binding checked by satisfies',
    },
    {
      code: "const read = (): Outcome => { return 'synced' satisfies Outcome; };",
      errors: [ERROR],
      name: 'a returned value checked by satisfies',
    },
    {
      code: 'const user = ({ id: 1 } as User) satisfies User;',
      errors: [ERROR],
      name: 'a satisfies on an assertion that is not const',
    },
    {
      code: 'const users = [{ id: 1 } as const] satisfies readonly User[];',
      errors: [ERROR],
      name: 'a const assertion nested below the checked expression',
    },
  ],
  valid: [
    'const user: User = { id: 1 };',
    "const STAGES = ['brief', 'review'] as const satisfies readonly Stage[];",
    "const STAGES = <const>['brief', 'review'] satisfies readonly Stage[];",
    "const STAGES = (['brief', 'review'] as const) satisfies readonly Stage[];",
  ],
});
