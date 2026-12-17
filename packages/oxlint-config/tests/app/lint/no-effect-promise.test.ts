import { assert, describe, it } from '@effect/vitest';

import { noEffectPromise } from '#src/app/lint/no-effect-promise.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';
import { messageOf } from '#tests/helpers/message-of.ts';

ruleTester.run('house/no-effect-promise', noEffectPromise, {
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
    {
      code: 'const loaded = Effect.tryPromise({ catch: Cause.die, try: load });',
      errors: [
        {
          messageId: 'dieInErrorChannel',
        },
      ],
      name: 'a rejection that stays a Cause in the error channel',
    },
    {
      code: 'const loaded = Effect.tryPromise({ catch: Cause.die, try: load }).pipe(Effect.timeout(limit));',
      errors: [
        {
          messageId: 'dieInErrorChannel',
        },
      ],
      name: 'a pipe without the catch that turns the Cause into a defect',
    },
    {
      code: 'const loaded = Effect.tryPromise({ catch: Cause.die, try: load }).pipe(Effect.catch(Effect.fail));',
      errors: [
        {
          messageId: 'dieInErrorChannel',
        },
      ],
      name: 'a catch that fails with the Cause instead of its cause',
    },
  ],
  valid: [
    'const response = Effect.tryPromise({ catch: failure, try: () => { return answer(request); } });',
    'const stored = io(() => { return bucket.get(key); });',
    'const pending = runtime.promise(program);',
    'const loaded = Effect.tryPromise({ catch: Cause.die, try: load }).pipe(Effect.catch(Effect.failCause));',
    'const loaded = pipe(Effect.tryPromise({ catch: Cause.die, try: load }), Effect.catch(Effect.failCause));',
    "import * as Fx from 'effect/Effect'; import { die } from 'effect/Cause'; const loaded = Fx.tryPromise({ catch: die, try: load }).pipe(Fx.catch(Fx.failCause));",
  ],
});

describe('house/no-effect-promise message', () => {
  it('names the defect-only loader form', () => {
    assert.include(messageOf(noEffectPromise, 'effectPromise'), 'a loader whose rejection is a defect (a dynamic import of a bundled chunk)');
  });

  it('names Cause.die in the loader form', () => {
    assert.include(messageOf(noEffectPromise, 'effectPromise'), "Effect.tryPromise({ catch: Cause.die, try: () => import('./chunk.js') })");
  });
});
