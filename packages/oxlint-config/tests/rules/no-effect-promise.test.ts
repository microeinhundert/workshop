import { ruleTester } from '#src/rule-tester.ts';
import { noEffectPromise } from '#src/rules/no-effect-promise.ts';

ruleTester.run('studio/no-effect-promise', noEffectPromise, {
  invalid: [
    {
      code: 'const response = Effect.promise(() => { return answer(request); });',
      errors: [
        {
          messageId: 'effectPromise',
        },
      ],
    },
    {
      code: 'const disposed = Array.map(disposers, Effect.promise);',
      errors: [
        {
          messageId: 'effectPromise',
        },
      ],
    },
  ],
  valid: ['const response = Effect.tryPromise({ catch: failure, try: () => { return answer(request); } });', 'const stored = io(() => { return bucket.get(key); });', 'const pending = runtime.promise(program);'],
});
