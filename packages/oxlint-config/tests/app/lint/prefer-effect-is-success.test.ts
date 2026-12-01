import { assert, describe, it } from '@effect/vitest';

import { preferEffectIsSuccess } from '#src/app/lint/prefer-effect-is-success.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic of a match that answers `true` on success.
 */
const SUCCESS_ERROR = {
  messageId: 'isSuccess',
};

/**
 * The diagnostic of a match that answers `true` on failure.
 */
const FAILURE_ERROR = {
  messageId: 'isFailure',
};

describe('studio/prefer-effect-is-success', () => {
  it('names, for a Promise, the Effect.catchIf that lets every unexpected rejection die before Effect.isSuccess', () => {
    assert.include(preferEffectIsSuccess.meta?.messages?.isSuccess, '`Effect.tryPromise({ catch, try })`, then `Effect.catchIf` to `Effect.die` every rejection but the expected one, then `Effect.isSuccess`');
    assert.notInclude(preferEffectIsSuccess.meta?.messages?.isSuccess, 'Effect.isSuccess(Effect.tryPromise(');
  });

  ruleTester.run('studio/prefer-effect-is-success', preferEffectIsSuccess, {
    invalid: [
      {
        code: 'const settled = effect.pipe(Effect.match({ onFailure: Function.constFalse, onSuccess: Function.constTrue }));',
        errors: [SUCCESS_ERROR],
        name: 'a match in a pipe method',
      },
      {
        code: 'const settled = Effect.match(effect, { onSuccess: Function.constTrue, onFailure: Function.constFalse });',
        errors: [SUCCESS_ERROR],
        name: 'data-first, the handlers in either order',
      },
      {
        code: 'const failed = pipe(effect, Effect.match({ onFailure: Function.constTrue, onSuccess: Function.constFalse }));',
        errors: [FAILURE_ERROR],
        name: 'the reverse, true on failure',
      },
      {
        code: "import { Effect as E, Function as F } from 'effect'; E.match(effect, { onFailure: F.constFalse, onSuccess: F.constTrue });",
        errors: [SUCCESS_ERROR],
        name: 'aliased imports',
      },
      {
        code: "import { constFalse, constTrue } from 'effect/Function'; import * as Effect from 'effect/Effect'; Effect.match(effect, { onFailure: constFalse, onSuccess: constTrue });",
        errors: [SUCCESS_ERROR],
        name: 'the constants imported from the Function module',
      },
    ],
    valid: [
      'const settled = Effect.isSuccess(effect);',
      'const failed = Effect.isFailure(effect);',
      'const named = Effect.match(effect, { onFailure: Function.constFalse, onSuccess: isNamed });',
      'const settled = Effect.match(effect, { onFailure: Function.constTrue, onSuccess: Function.constTrue });',
      'const parsed = Result.match(result, { onFailure: Function.constFalse, onSuccess: Function.constTrue });',
      'const settled = Effect.match(effect, handlers);',
      'const settled = Effect.match(effect, { ...handlers, onSuccess: Function.constTrue, onFailure: Function.constFalse });',
    ],
  });
});
