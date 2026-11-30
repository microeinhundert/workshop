import { assert, describe, it } from '@effect/vitest';
import { HookPayloadSchema } from '@studio/harness-kit';
import { Schema } from '@studio/harness-kit/effect';

describe('Effect export', () => {
  it('is the copy of Effect the bundled library is built with', () => {
    const struct = Schema.Struct({});

    assert.strictEqual(Object.getPrototypeOf(HookPayloadSchema), Object.getPrototypeOf(struct));
  });
});
