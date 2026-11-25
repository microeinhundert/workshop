import { assert, describe, it } from '@effect/vitest';
import { Array, String } from 'effect';

import { DETAIL_PREVIEW_WIDTHS, PREVIEW_VERSION, previewImageUrl, previewSourceSet, TILE_PREVIEW_WIDTHS } from '#src/shared/lib/preview-images.ts';

describe('Preview images', () => {
  it('replaces any query on the image URL with the view, width and current preview version', () => {
    assert.strictEqual(previewImageUrl('/image?signature=signed', 320, 'tile'), `/image?view=tile&width=320&version=${PREVIEW_VERSION}`);
  });

  it.each([
    {
      view: 'detail',
      widths: DETAIL_PREVIEW_WIDTHS,
    },
    {
      view: 'tile',
      widths: TILE_PREVIEW_WIDTHS,
    },
  ])('offers every $view width in its source set', ({ view, widths }) => {
    const candidates = Array.map(widths, (width) => {
      return `${previewImageUrl('/image', width, view)} ${width}w`;
    });

    const sourceSet = previewSourceSet('/image', view);

    assert.deepStrictEqual(String.split(sourceSet, ', '), candidates);
  });
});
