import { assert, describe, it } from '@effect/vitest';
import { Array, String } from 'effect';

import { offeredWidths } from '#tests/helpers/preview-views.ts';
import { PreviewViewSchema } from '@/features/results/model/preview-spec';
import { previewImageUrl, previewSourceSet } from '@/shared/lib/preview-images';

describe('Preview images', () => {
  it('replaces any query on the image URL', () => {
    assert.strictEqual(previewImageUrl('/image?signature=signed', 320, 'gallery'), '/image?view=gallery&width=320');
  });

  it.each(
    Array.map(PreviewViewSchema.literals, (view) => {
      return { view };
    }),
  )('offers every $view width in its source set', ({ view }) => {
    const candidates = Array.map(offeredWidths(view), (width) => {
      return `${previewImageUrl('/image', width, view)} ${width}w`;
    });

    const sourceSet = previewSourceSet('/image', view);

    assert.deepStrictEqual(String.split(sourceSet, ', '), candidates);
  });
});
