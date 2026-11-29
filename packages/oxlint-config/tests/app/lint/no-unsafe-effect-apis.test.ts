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
        {
          code: "import { makeUnsafe } from 'effect/Semaphore'; const permit = makeUnsafe(1);",
          errors: [
            {
              data: {
                api: 'Semaphore.makeUnsafe',
              },
              messageId: 'unsafeApi',
            },
          ],
          name: 'a named import of a subpath',
        },
        {
          code: "import { makeUnsafe as make } from 'effect/Semaphore'; const permit = make(1);",
          errors: [
            {
              data: {
                api: 'Semaphore.makeUnsafe',
              },
              messageId: 'unsafeApi',
            },
          ],
          name: 'an aliased import of a subpath',
        },
        {
          code: 'const { makeUnsafe } = Semaphore; const permit = makeUnsafe(1);',
          errors: [
            {
              data: {
                api: 'Semaphore.makeUnsafe',
              },
              messageId: 'unsafeApi',
            },
          ],
          name: 'a destructuring of the module',
        },
        {
          code: 'const parsed = Tool.unsafeSecureJsonParse(text);',
          errors: [
            {
              data: {
                api: 'Tool.unsafeSecureJsonParse',
              },
              messageId: 'unsafeApi',
            },
          ],
          name: 'an API named with the prefix',
        },
        {
          code: "import { Persistence } from 'effect/persistence'; const expires = Persistence.unsafeTtlToExpires(clock, ttl);",
          errors: [
            {
              data: {
                api: 'Persistence.unsafeTtlToExpires',
              },
              messageId: 'unsafeApi',
            },
          ],
          name: 'an imported API named with the prefix',
        },
        {
          code: 'const state = fiber.pollUnsafe();',
          errors: [
            {
              data: {
                api: '.pollUnsafe',
              },
              messageId: 'unsafeApi',
            },
          ],
          name: 'a method called on a value',
        },
        {
          code: 'const clock = { currentTimeMillisUnsafe: time.nowUnsafe };',
          errors: [
            {
              data: {
                api: '.nowUnsafe',
              },
              messageId: 'unsafeApi',
            },
          ],
          name: 'a method read from a value without a call',
        },
        {
          code: "const now = clock['currentTimeMillisUnsafe']();",
          errors: [
            {
              data: {
                api: '.currentTimeMillisUnsafe',
              },
              messageId: 'unsafeApi',
            },
          ],
          name: 'a method named by a string key',
        },
      ],
      valid: [
        "import { make } from 'effect/Semaphore'; const permit = make(1);",
        'const { make } = Semaphore;',
        'const parsed = Tool.unsafe(text);',
        'const flag = Config.unsafely;',
        'const random = SecureRandom.SecureRandom;',
        'const permit = Semaphore.make(1);',
        'const clock = { currentTimeMillisUnsafe: now };',
      ],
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
          code: "import { makeMemoMapUnsafe } from 'effect/Layer'; const memoMap = makeMemoMapUnsafe();",
          options: [
            {
              allow: ['Layer.makeMemoMapUnsafe'],
            },
          ],
        },
        {
          code: 'const memoMap = Layer.makeMemoMapUnsafe();',
          options: [
            {
              allow: ['Layer.makeMemoMapUnsafe'],
            },
          ],
        },
        {
          code: 'const clock = { currentTimeMillisUnsafe: time.nowUnsafe };',
          name: 'a method read from a value, allowed by its name',
          options: [
            {
              allow: ['.nowUnsafe'],
            },
          ],
        },
        {
          code: 'const state = fiber.pollUnsafe();',
          name: 'a method called on a value, allowed by its name',
          options: [
            {
              allow: ['.pollUnsafe'],
            },
          ],
        },
      ],
    });
  });
});
