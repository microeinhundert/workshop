import { assert, describe, it } from '@effect/vitest';

import { isLoadedImage } from '#src/shared/ui/preview-image/preview-image-state.ts';

describe('Loaded image', () => {
  it('is not loaded while the browser still loads it', () => {
    assert.isFalse(
      isLoadedImage({
        complete: false,
        naturalWidth: 0,
      }),
    );
  });

  it('is loaded once the browser finished it with a picture', () => {
    assert.isTrue(
      isLoadedImage({
        complete: true,
        naturalWidth: 320,
      }),
    );
  });

  it('is not judged when it is finished without a picture', () => {
    assert.isFalse(
      isLoadedImage({
        complete: true,
        naturalWidth: 0,
      }),
    );
  });
});
