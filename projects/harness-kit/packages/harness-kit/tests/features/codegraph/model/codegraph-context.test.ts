import { assert, describe, it } from '@effect/vitest';

import { staleLockIndexContext } from '#src/features/codegraph/model/codegraph-context.ts';

describe('the contexts of CodeGraph', () => {
  it('name the checkout in the commands that clear a stale lock as one word of the shell', () => {
    const context = staleLockIndexContext("/work/it's $(id)", 'the lock remains', 'npx');

    assert.include(context, "run `npx codegraph unlock '/work/it'\\''s $(id)'`, then `npx codegraph sync '/work/it'\\''s $(id)'`.");
  });
});
