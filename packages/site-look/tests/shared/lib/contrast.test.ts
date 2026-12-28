import { assert, describe, it } from '@effect/vitest';

import { contrastRatio } from '#src/app/contrast.ts';

describe('contrastRatio', () => {
  it('is 21 between black and white, whichever comes first, and 1 between a colour and itself', () => {
    assert.strictEqual(contrastRatio('#000000', '#ffffff'), 21);
    assert.strictEqual(contrastRatio('#ffffff', '#000000'), 21);
    assert.strictEqual(contrastRatio('#2a46b0', '#2a46b0'), 1);
  });
});
