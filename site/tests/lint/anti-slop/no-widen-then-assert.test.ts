import { ruleTester } from '#tests/helpers/rule-tester.ts';
import { noWidenThenAssert } from '#tooling/lint/anti-slop/rules/no-widen-then-assert.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = { messageId: 'widenThenAssert' };

ruleTester.run('anti-slop/no-widen-then-assert', noWidenThenAssert, {
  invalid: [
    {
      code: "const source = { id: 'second' }; const widened: unknown = source; const parsed = widened as { readonly id: string };",
      errors: [ERROR],
    },
  ],
  valid: ["const source = { id: 'first' }; const widened: unknown = source;", 'declare const input: unknown; const parsed = input as { readonly id: string };'],
});
