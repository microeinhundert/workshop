import { assert, describe, it } from '@effect/vitest';

import { gif } from '#src/features/images/lib/gif-images.ts';
import { ascii } from '#tests/helpers/image-bytes.ts';

describe('GIF images', () => {
  it('decodes to bytes that start with the GIF signature', () => {
    assert.strictEqual(ascii(gif(), 0, 6), 'GIF87a');
  });
});
