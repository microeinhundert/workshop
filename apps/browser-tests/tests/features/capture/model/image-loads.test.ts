import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { decodeImageLoads, hasFailedImage } from '#src/features/capture/model/image-loads.ts';

/**
 * The address of a preview image of the Site.
 */
const PREVIEW = 'http://localhost/previews/person.jpg';

describe('Image loads', () => {
  it('finds no failed image once every image loaded', () => {
    assert.isFalse(
      hasFailedImage([
        {
          failed: false,
          src: PREVIEW,
        },
      ]),
    );
  });

  it('finds a failed image the page has not loaded again since', () => {
    assert.isTrue(
      hasFailedImage([
        {
          failed: false,
          src: 'http://localhost/previews/scene.jpg',
        },
        {
          failed: true,
          src: PREVIEW,
        },
      ]),
    );
  });

  it('counts an image that failed and then loaded on a retry as loaded', () => {
    assert.isFalse(
      hasFailedImage([
        {
          failed: true,
          src: PREVIEW,
        },
        {
          failed: false,
          src: PREVIEW,
        },
      ]),
    );
  });

  it.effect('reads the loads the page marked', () => {
    return Effect.gen(function* () {
      const loads = yield* decodeImageLoads([
        {
          failed: true,
          src: PREVIEW,
        },
      ]);

      assert.isTrue(hasFailedImage(loads));
    });
  });
});
