// @vitest-environment happy-dom
import { assert, describe, it, onTestFinished } from '@effect/vitest';
import type { ComponentView } from '@studio/test-kit/component-views.ts';
import { Array } from 'effect';
import { createElement } from 'remix/component';
import { render } from 'remix/component/test';

import { previewSourceSet } from '#src/shared/lib/preview-images.ts';
import { IMAGE_TILE_SIZES } from '#src/shared/ui/grid-sizes.ts';
import { PreviewImage } from '#src/shared/ui/preview-image/preview-image.tsx';

/**
 * A gallery preview link as the server presents it.
 */
const GALLERY_PREVIEW = 'https://studio.example/image/draft/job?view=gallery&width=480';

/**
 * The attributes of the rendered image that select, size and load its rendition.
 */
const imageSources = (view: ComponentView) => {
  return Array.map(['alt', 'src', 'srcset', 'sizes', 'loading'], (name) => {
    return view.$('img')?.getAttribute(name);
  });
};

describe('Preview image', () => {
  it('offers the renditions of its view at the widths it is drawn at, loading lazily', () => {
    const view = render(
      createElement(PreviewImage, {
        alt: 'Preview',
        class: 'tile',
        sizes: IMAGE_TILE_SIZES,
        src: GALLERY_PREVIEW,
        view: 'gallery',
        whenUnavailable: 'labelled',
      }),
    );

    onTestFinished(view.cleanup);

    assert.deepStrictEqual(imageSources(view), ['Preview', GALLERY_PREVIEW, previewSourceSet(GALLERY_PREVIEW, 'gallery'), IMAGE_TILE_SIZES, 'lazy']);
  });

  it('picks the detail renditions for the viewer', () => {
    const view = render(
      createElement(PreviewImage, {
        alt: 'Result',
        class: 'slide',
        sizes: '100vw',
        src: '/image?view=detail&width=960',
        view: 'detail',
        whenUnavailable: 'labelled',
      }),
    );

    onTestFinished(view.cleanup);

    assert.strictEqual(view.$('img')?.getAttribute('srcset'), previewSourceSet('/image?view=detail&width=960', 'detail'));
  });
});
