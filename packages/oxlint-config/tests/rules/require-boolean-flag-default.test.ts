import { ruleTester } from '#src/rule-tester.ts';
import { requireBooleanFlagDefault } from '#src/rules/require-boolean-flag-default.ts';

/**
 * The diagnostic of a boolean switch whose absent value is unspecified.
 */
const ERROR = {
  messageId: 'booleanDefault',
};

ruleTester.run('studio/require-boolean-flag-default', requireBooleanFlagDefault, {
  invalid: [
    {
      code: "Flag.Boolean('delete');",
      errors: [ERROR],
    },
    {
      code: "Flag.Boolean('delete').pipe(Flag.withDescription('Delete records'));",
      errors: [ERROR],
    },
    {
      code: "Flag['Boolean']('delete').pipe(Flag.withAlias('d'));",
      errors: [ERROR],
    },
    {
      code: "Flag.Boolean('delete').pipe(Other.withDefault(false));",
      errors: [ERROR],
    },
  ],
  valid: ["Flag.Boolean('delete').pipe(Flag.withDefault(false));", "Flag.Boolean('enabled').pipe(Flag.withDefault(true), Flag.withDescription('Enable'));", "Flag.String('name');", "Other.Boolean('flag');"],
});
