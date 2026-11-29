import { noWidenThenAssert } from '#src/app/lint/no-widen-then-assert.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'widenThenAssert',
};

ruleTester.run('studio/no-widen-then-assert', noWidenThenAssert, {
  invalid: [
    {
      code: "const source = { id: 'second' }; const widened: unknown = source; const parsed = widened as { readonly id: string };",
      errors: [ERROR],
    },
  ],
  valid: ["const source = { id: 'first' }; const widened: unknown = source;", 'declare const input: unknown; const parsed = input as { readonly id: string };'],
});
