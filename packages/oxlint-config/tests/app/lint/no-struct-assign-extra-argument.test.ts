import { noStructAssignExtraArgument } from '#src/app/lint/no-struct-assign-extra-argument.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'extraArgument',
};

ruleTester.run('house/no-struct-assign-extra-argument', noStructAssignExtraArgument, {
  invalid: [
    {
      code: 'const files = Struct.assign(base, readme, license);',
      errors: [ERROR],
      name: 'a third struct',
    },
    {
      code: 'const files = Struct.assign(base, readme, license, notice);',
      errors: [ERROR],
      name: 'more than three structs',
    },
    {
      code: "import { Struct as S } from 'effect'; const files = S.assign(base, readme, license);",
      errors: [ERROR],
      name: 'an aliased import',
    },
  ],
  valid: [
    'const files = Struct.assign(base, readme);',
    'const files = pipe(base, Struct.assign(readme));',
    'const files = Struct.assign(Struct.assign(base, readme), license);',
    'const files = Struct.assign(base, ...others);',
    "import { Struct } from 'other'; const files = Struct.assign(base, readme, license);",
  ],
});
