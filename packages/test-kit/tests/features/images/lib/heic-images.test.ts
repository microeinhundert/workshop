import { assert, describe, it } from '@effect/vitest';

import { heic } from '#src/features/images/lib/heic-images.ts';
import { ascii } from '#tests/helpers/image-bytes.ts';

describe('HEIC images', () => {
  it('decodes to bytes that start with the HEIC file type box', () => {
    assert.strictEqual(ascii(heic(), 4, 12), 'ftypheic');
  });
});
