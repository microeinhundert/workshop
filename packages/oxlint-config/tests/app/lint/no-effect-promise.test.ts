import { noEffectPromise } from '#src/app/lint/no-effect-promise.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

ruleTester.run('studio/no-effect-promise', noEffectPromise, {
  invalid: [
    {
      code: "import * as Fx from 'effect/Effect'; const response = Fx.promise(() => { return answer(request); });",
      errors: [
        {
          messageId: 'effectPromise',
        },
      ],
      name: 'a namespace import of a subpath',
    },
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
