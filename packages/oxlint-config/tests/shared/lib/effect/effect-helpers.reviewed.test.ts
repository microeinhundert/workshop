import { assert, describe, it } from '@effect/vitest';
import { Array, HashSet } from 'effect';

import { FIRST_ARGUMENTS, UNARY_STEPS } from '#src/shared/lib/effect/effect-helpers.ts';

describe('the helpers reviewed by hand', () => {
  it('lists the helpers that take their data first or alone, and leaves out the constructors and the zips', () => {
    assert.isTrue(
      Array.every(['Effect.forkChild', 'Effect.catchTags'], (name) => {
        return HashSet.has(FIRST_ARGUMENTS, name);
      }),
    );
    assert.isFalse(
      Array.some(['Effect.catchTag', 'Effect.fromOption', 'Effect.forkIn', 'Effect.replicateEffect', 'Effect.withSpan', 'Layer.withSpan'], (name) => {
        return HashSet.has(FIRST_ARGUMENTS, name);
      }),
    );
    assert.isTrue(
      Array.every(['Layer.build', 'Effect.fromOption', 'Effect.forkChild', 'String.trimEnd', 'cli.Flag.optional'], (name) => {
        return HashSet.has(UNARY_STEPS, name);
      }),
    );
    assert.isFalse(
      Array.some(['Effect.succeed', 'Option.some', 'Result.succeed', 'Effect.fail'], (name) => {
        return HashSet.has(UNARY_STEPS, name);
      }),
    );
    assert.isFalse(HashSet.has(FIRST_ARGUMENTS, 'Effect.zip'));
  });
});
