import { assert, describe, it } from '@effect/vitest';

import { ico } from '#src/features/images/lib/ico-images.ts';

describe('ICO images', () => {
  it('decodes to bytes that start with the ICO header', () => {
    assert.deepStrictEqual(ico().subarray(0, 4), Uint8Array.of(0, 0, 1, 0));
  });
});
