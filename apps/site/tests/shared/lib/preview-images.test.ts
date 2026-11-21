import { assert, describe, it } from '@effect/vitest';
import { Array, String } from 'effect';

import { PreviewViewSchema } from '#src/features/results/model/preview-spec.ts';
import { previewImageUrl, previewSourceSet } from '#src/shared/lib/preview-images.ts';
import { offeredWidths } from '#tests/helpers/preview-views.ts';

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
