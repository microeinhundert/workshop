import { assert, describe, it } from '@effect/vitest';

import { noTryCatchInTests } from '#src/app/lint/no-try-catch-in-tests.ts';
import { ruleTester } from '#src/shared/lib/rule-tester.ts';

/**
 * The diagnostic each rejected `try` statement reports.
 */
const TRY_ERROR = {
  messageId: 'tryStatement',
};

/**
 * The diagnostic each rejected Promise `.catch` reports.
 */
const CATCH_ERROR = {
  messageId: 'promiseCatch',
};

describe('studio/no-try-catch-in-tests', () => {
  it('names, for whether a Promise settled, the Effect.catchIf that lets every unexpected rejection die before Effect.isSuccess', () => {
    assert.include(noTryCatchInTests.meta?.messages?.promiseCatch, '`Effect.tryPromise({ catch, try })`, then `Effect.catchIf` to `Effect.die` every rejection but the expected one, then `Effect.isSuccess`');
    assert.notInclude(noTryCatchInTests.meta?.messages?.promiseCatch, 'Effect.isSuccess(Effect.tryPromise(');
  });

  ruleTester.run('studio/no-try-catch-in-tests', noTryCatchInTests, {
    invalid: [
      {
        code: "it('rejects a missing draft', () => { try { readDraft(id); } catch (error) { assert.instanceOf(error, DraftNotFound); } });",
        errors: [TRY_ERROR],
      },
      {
        code: "it.effect('opens', () => { try { return Effect.scoped(open); } finally { done(); } });",
        errors: [TRY_ERROR],
      },
      {
        code: 'const rejected = handler(request).then(Function.constFalse).catch(Function.constTrue);',
        errors: [CATCH_ERROR],
      },
      {
        code: "const rejected = handler(request)['catch'](Function.constTrue);",
        errors: [CATCH_ERROR],
      },
      {
        code: "import { Effect } from 'effect'; const answered = answer.catch(recover);",
        errors: [CATCH_ERROR],
      },
    ],
    valid: [
      "import { Effect } from 'effect'; const failure = Effect.flip(readDraft(id));",
      "import { Effect } from 'effect'; const recovered = Effect.catch(readDraft(id), recover);",
      "import { Effect, Stream } from 'effect'; const recovered = drafts.pipe(Stream.catch(recover), Effect.catch(recover));",
      "import * as Fx from 'effect/Effect'; const recovered = Fx.catch(readDraft(id), recover);",
      "import { Effect } from 'effect'; const rejected = Effect.isFailure(Effect.tryPromise(() => { return handler(request); }));",
    ],
  });
});
