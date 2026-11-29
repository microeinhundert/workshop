import { describe } from '@effect/vitest';

import { noUnsafeEffectApis } from '#src/app/lint/no-unsafe-effect-apis.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

describe('studio/no-unsafe-effect-apis', () => {
  describe('rejects every unsafe API by default', () => {
    ruleTester.run('studio/no-unsafe-effect-apis', noUnsafeEffectApis, {
      invalid: [
        {
          code: "import * as R from 'effect/Ref'; const value = R.getUnsafe(ref);",
          errors: [
            {
              data: {
                api: 'Ref.getUnsafe',
              },
              messageId: 'unsafeApi',
            },
          ],
          name: 'a namespace import of a subpath',
        },
        {
          code: 'const random = SecureRandom.make(SecureRandom.randomBytesUnsafe);',
          errors: [
            {
              data: {
                api: 'SecureRandom.randomBytesUnsafe',
              },
              messageId: 'unsafeApi',
            },
          ],
        },
        {
          code: 'const permit = Semaphore.makeUnsafe(1);',
          errors: [
            {
              data: {
                api: 'Semaphore.makeUnsafe',
              },
              messageId: 'unsafeApi',
            },
          ],
        },
        {
          code: "const value = Ref['getUnsafe'](ref);",
          errors: [
            {
              data: {
                api: 'Ref.getUnsafe',
              },
              messageId: 'unsafeApi',
            },
          ],
        },
      ],
      valid: ['const random = SecureRandom.SecureRandom;', 'const permit = Semaphore.make(1);', 'const clock = { currentTimeMillisUnsafe: now };', 'const now = clock.currentTimeMillisUnsafe();'],
    });
  });

  describe('accepts the unsafe APIs its options allow', () => {
    ruleTester.run('studio/no-unsafe-effect-apis', noUnsafeEffectApis, {
      invalid: [
        {
          code: 'const permit = Semaphore.makeUnsafe(1);',
          errors: [
            {
              messageId: 'unsafeApi',
            },
          ],
          options: [
            {
              allow: ['Layer.makeMemoMapUnsafe'],
            },
          ],
        },
      ],
      valid: [
        {
          code: 'const memoMap = Layer.makeMemoMapUnsafe();',
          options: [
            {
              allow: ['Layer.makeMemoMapUnsafe'],
            },
          ],
        },
      ],
    });
  });
});
