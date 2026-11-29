import { assert, describe, it } from '@effect/vitest';

import { jpeg2000 } from '#src/features/images/lib/jpeg2000-images.ts';
import { ascii } from '#tests/helpers/image-bytes.ts';

describe('JPEG 2000 images', () => {
  it('decodes to bytes that start with the JPEG 2000 signature box', () => {
    assert.strictEqual(ascii(jpeg2000(), 4, 8), 'jP  ');
  });
});
