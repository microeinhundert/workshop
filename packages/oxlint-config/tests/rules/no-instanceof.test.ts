import { ruleTester } from '#src/rule-tester.ts';
import { noInstanceof } from '#src/rules/no-instanceof.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'instanceof',
};

ruleTester.run('studio/no-instanceof', noInstanceof, {
  invalid: [
    {
      code: 'const isDate = value instanceof Date;',
      errors: [ERROR],
      name: 'built-in class',
    },
    {
      code: 'const isSignal = signal instanceof AbortSignal;',
      errors: [ERROR],
      name: 'platform class',
    },
    {
      code: 'const isError = value instanceof errors.NotFound;',
      errors: [ERROR],
      name: 'member expression',
    },
  ],
  valid: [
    'const isError = value instanceof Error;',
    'const isTypeError = value instanceof TypeError;',
    'const isAbort = value instanceof DOMException;',
    'const isDate = Predicate.isDate(value);',
    "const inOwner = 'key' in owner;",
  ],
});
