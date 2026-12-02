import { assert, describe, it } from '@effect/vitest';
import { HookEventSchema } from '@microeinhundert/harness-kit';
import { Schema } from '@microeinhundert/harness-kit/effect';

describe('Effect export', () => {
  it('is the copy of Effect the bundled library is built with', () => {
    const literals = Schema.Literals(['Stop']);

    assert.strictEqual(Object.getPrototypeOf(HookEventSchema), Object.getPrototypeOf(literals));
  });
});
