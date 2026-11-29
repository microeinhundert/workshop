import { noEffectFromResult } from '#src/app/lint/no-effect-from-result.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('studio/no-effect-from-result', noEffectFromResult, {
  invalid: [
    {
      code: 'const size = Effect.fromResult(requireSize(bytes));',
      errors: [
        {
          messageId: 'effectFromResult',
        },
      ],
    },
    {
      code: 'const lift = flow(decode, Effect.fromResult);',
      errors: [
        {
          messageId: 'effectFromResult',
        },
      ],
    },
  ],
  valid: ['const size = domain(() => { return requireSize(bytes); });', 'const failed = Effect.fromOption(found);', 'const lifted = Result.match(result, handlers);'],
});
