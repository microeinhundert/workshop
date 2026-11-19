import { Array, String } from 'effect';
import { describe, expect, it } from 'vite-plus/test';

import { offeredWidths } from '#tests/helpers/preview-views.ts';
import { PreviewViewSchema } from '@/features/results/model/preview-policy';
import { previewImageUrl, previewSourceSet } from '@/shared/lib/preview-images';

describe('Preview links', () => {
  it('replaces any query on the image URL', () => {
    expect(previewImageUrl('/image?signature=signed', 320, 'gallery')).toBe('/image?view=gallery&width=320');
  });

  it.each(PreviewViewSchema.literals)('offers every %s width in its source set', (view) => {
    const candidates = Array.map(offeredWidths(view), (width) => {
      return `${previewImageUrl('/image', width, view)} ${width}w`;
    });

    expect(String.split(previewSourceSet('/image', view), ', ')).toStrictEqual(candidates);
  });
});
