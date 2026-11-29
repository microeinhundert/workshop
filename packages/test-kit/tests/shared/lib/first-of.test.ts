import { assert, describe, it } from '@effect/vitest';
import { Effect, Exit } from 'effect';

import { firstOf } from '#src/shared/lib/first-of.ts';

describe('First of', () => {
  it.effect('succeeds with the first item and fails without one', () => {
    return Effect.gen(function* () {
      const first = yield* firstOf(['a', 'b']);
      const none = yield* Effect.exit(firstOf([]));

      assert.strictEqual(first, 'a');
      assert.isTrue(Exit.isFailure(none));
    });
  });
});
