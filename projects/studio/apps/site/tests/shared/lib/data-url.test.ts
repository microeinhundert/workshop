import { assert, describe, it } from '@effect/vitest';

import { dataUrl } from '#src/shared/lib/data-url.ts';

describe('Data URL', () => {
  it('draws base64 image data as its MIME type', () => {
    assert.strictEqual(
      dataUrl({
        data: 'cGhvdG8=',
        mime: 'image/png',
      }),
      'data:image/png;base64,cGhvdG8=',
    );
  });
});
