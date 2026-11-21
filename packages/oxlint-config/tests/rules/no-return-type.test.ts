import { ruleTester } from '#src/rule-tester.ts';
import { noReturnType } from '#src/rules/no-return-type.ts';

/**
 * The diagnostic each rejected case reports.
 */
const ERROR = {
  messageId: 'returnType',
};

ruleTester.run('studio/no-return-type', noReturnType, {
  invalid: [
    {
      code: 'const make = () => { return 1; }; type Made = ReturnType<typeof make>;',
      errors: [ERROR],
    },
    {
      code: 'type Result = Effect.Success<ReturnType<typeof operation>>;',
      errors: [ERROR],
    },
    {
      code: 'const read = (view: ReturnType<typeof render>) => { return view; };',
      errors: [ERROR],
    },
    {
      code: 'type Item = ReturnType<Group["items"]>[number];',
      errors: [ERROR],
    },
    {
      code: 'type Nested = ReturnType<ReturnType<typeof factory>>;',
      errors: [ERROR, ERROR],
    },
  ],
  valid: [
    'interface Made { readonly value: number }; const make = (): Made => { return { value: 1 }; };',
    'type Result = Effect.Success<typeof program>;',
    'type Shape = Context.Service.Shape<typeof Service>;',
    'type Arguments = Parameters<typeof operation>;',
    'type Returned = Library.ReturnType<string>;',
  ],
});
