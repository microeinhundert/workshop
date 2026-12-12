// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';

import { erroredImageSource, loadedImageSource } from '#src/features/images/lib/image-outcomes.ts';

/**
 * What an image of the test document reports once it has `src`.
 */
const finishOf = (src: string) => {
  const image = document.createElement('img');
  image.setAttribute('src', src);

  return {
    complete: image.complete,
    naturalHeight: image.naturalHeight,
    naturalWidth: image.naturalWidth,
  };
};

describe('Image outcomes', () => {
  it('finish a loaded image with the size of its picture', () => {
    assert.deepStrictEqual(finishOf(loadedImageSource(320, 240)), {
      complete: true,
      naturalHeight: 240,
      naturalWidth: 320,
    });
  });

  it('finish an errored image complete, without a picture', () => {
    assert.deepStrictEqual(finishOf(erroredImageSource), {
      complete: true,
      naturalHeight: 0,
      naturalWidth: 0,
    });
  });
});
