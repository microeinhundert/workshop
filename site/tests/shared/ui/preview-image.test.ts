// @vitest-environment happy-dom
import { describe, it } from '@effect/vitest';
import { Array, Effect } from 'effect';
import { createElement } from 'remix/component';
import { render } from 'remix/component/test';
import { expect } from 'vite-plus/test';

import { previewSourceSet } from '@/shared/lib/preview-images';
import { PreviewImage } from '@/shared/ui/preview-image';
import { type PreviewLayout, previewSizes } from '@/shared/ui/preview-sizes';

/**
 * A gallery preview link as the server presents it.
 */
const GALLERY_PREVIEW = 'https://studio.example/image/draft/job?view=gallery&width=480';

/**
 * The attributes of the rendered image that select and size its rendition.
 */
const imageSources = (view: ReturnType<typeof render>) => {
  return Array.map(['src', 'srcset', 'sizes', 'width', 'height'], (name) => {
    return view.$('img')?.getAttribute(name);
  });
};

describe('Preview images', () => {
  it('offers the gallery renditions of the presented preview at the gallery sizes', () => {
    const view = render(createElement(PreviewImage, { alt: 'Preview', src: GALLERY_PREVIEW, variant: 'gallery' }));
    expect(imageSources(view)).toStrictEqual([GALLERY_PREVIEW, previewSourceSet(GALLERY_PREVIEW, 'gallery'), previewSizes({ variant: 'gallery' }), null, null]);
    view.cleanup();
  });

  it('reserves the native size of a result preview', () => {
    const layout: PreviewLayout = { height: 1024, variant: 'result', width: 768 };
    const view = render(createElement(PreviewImage, { ...layout, alt: 'Result', src: '/image?view=detail&width=960' }));
    expect(imageSources(view)).toStrictEqual(['/image?view=detail&width=960', previewSourceSet('/image', 'detail'), previewSizes(layout), '768', '1024']);
    view.cleanup();
  });

  it('shows the placeholder while there is no image', () => {
    const view = render(createElement(PreviewImage, { alt: 'Preview', placeholder: 'Generating', src: undefined, variant: 'gallery' }));
    expect([view.$('img'), view.$('span')?.textContent]).toStrictEqual([null, 'Generating']);
    view.cleanup();
  });

  it.effect('explains that the preview is unavailable once the image fails to load', () => {
    return Effect.gen(function* () {
      const view = render(createElement(PreviewImage, { alt: 'Member', placeholder: 'Generating', src: '/image?view=detail&width=960', variant: 'detail' }));

      yield* Effect.promise(() => {
        return view.act(() => {
          view.$('img')?.dispatchEvent(new Event('error'));
        });
      });

      expect([view.$('img'), view.$('span')?.textContent]).toStrictEqual([null, 'Preview unavailable. You can still download the original.']);
      view.cleanup();
    });
  });
});
