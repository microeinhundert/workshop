import { assert, describe, it } from '@effect/vitest';

import { capturesOf } from '#src/features/views/lib/html-captures.ts';

describe('HTML captures', () => {
  it('collects the first group of every match on a page', () => {
    assert.deepStrictEqual(capturesOf('<a href="/one"></a><a href="/two"></a>', /href="([^"]+)"/gu), ['/one', '/two']);
  });
});
