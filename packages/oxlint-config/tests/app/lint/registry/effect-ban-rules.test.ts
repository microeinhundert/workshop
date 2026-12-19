import { assert, describe, it } from '@effect/vitest';
import { Option, String } from 'effect';

import { effectBanRules } from '#src/app/lint/registry/effect-ban-rules.ts';
import { effectRules } from '#src/app/lint/registry/effect-rules.ts';

describe('the effect ban rules', () => {
  it('note the one form of a foreign Promise that source accepts, since `Effect.promise` is banned in source', () => {
    const note = Option.fromNullishOr(effectBanRules['no-expected-promise-defect']?.note);

    assert.isFalse(Option.exists(note, String.includes('in `Effect.promise`')));
    assert.isTrue(Option.exists(note, String.includes('`Effect.tryPromise({ catch: Cause.die, try })`')));
  });

  it('leaves the semaphore construction ban to a package that bundles into a Worker', () => {
    assert.strictEqual(effectRules['no-semaphore-in-workers']?.level, 'off');
  });
});
