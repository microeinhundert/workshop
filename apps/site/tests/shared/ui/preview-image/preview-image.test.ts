// @vitest-environment happy-dom
import { assert, describe, it, onTestFinished } from '@effect/vitest';
import type { ComponentView } from '@studio/test-kit/component-views.ts';
import { Array, Tuple } from 'effect';
import { createElement } from 'remix/component';
import { render } from 'remix/component/test';

import { previewSourceSet } from '#src/shared/lib/preview-images.ts';
import { TILE_GRID_SIZES } from '#src/shared/ui/grid-sizes.ts';
import { PreviewImage, PreviewImageFallback } from '#src/shared/ui/preview-image/preview-image.tsx';

/**
 * A tile preview link as the server presents it.
 */
const TILE_PREVIEW = 'https://studio.example/image/draft/job?view=tile&width=640';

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
        fallback: 'labelled',
        sizes: TILE_GRID_SIZES.images,
        src: TILE_PREVIEW,
        view: 'tile',
      }),
    );

    onTestFinished(view.cleanup);

    assert.deepStrictEqual(imageSources(view), ['Preview', TILE_PREVIEW, previewSourceSet(TILE_PREVIEW, 'tile'), TILE_GRID_SIZES.images, 'lazy']);
  });

  it.each(
    Tuple.make(
      {
        loading: 'eager high',
        priority: 'main',
      },
      {
        loading: 'eager auto',
        priority: 'visible',
      },
      {
        loading: 'lazy auto',
        priority: 'deferred',
      },
    ),
  )('loads a $priority image with the loading and fetch priority $loading', ({ loading, priority }) => {
    const view = render(
      createElement(PreviewImage, {
        alt: 'Preview',
        class: 'tile',
        fallback: 'labelled',
        priority,
        sizes: TILE_GRID_SIZES.images,
        src: TILE_PREVIEW,
        view: 'tile',
      }),
    );

    onTestFinished(view.cleanup);

    assert.strictEqual(`${view.$('img')?.getAttribute('loading')} ${view.$('img')?.getAttribute('fetchpriority')}`, loading);
  });

  it('picks the detail renditions for the viewer', () => {
    const view = render(
      createElement(PreviewImage, {
        alt: 'Result',
        class: 'slide',
        fallback: 'labelled',
        sizes: '100vw',
        src: '/image?view=detail&width=960',
        view: 'detail',
      }),
    );

    onTestFinished(view.cleanup);

    assert.strictEqual(view.$('img')?.getAttribute('srcset'), previewSourceSet('/image?view=detail&width=960', 'detail'));
  });

  it('labels the fallback of a preview a person looks at', () => {
    const view = render(
      createElement(PreviewImageFallback, {
        labelled: true,
      }),
    );

    onTestFinished(view.cleanup);

    assert.deepStrictEqual([view.$('svg') === null, view.$('span')?.textContent, view.$('span')?.getAttribute('aria-hidden')], [false, 'Preview unavailable', null]);
  });

  it('hides the unlabelled fallback of a small image from assistive technology', () => {
    const view = render(
      createElement(PreviewImageFallback, {
        labelled: false,
      }),
    );

    onTestFinished(view.cleanup);

    assert.deepStrictEqual([view.$('svg') === null, view.$('span')?.textContent, view.$('span')?.getAttribute('aria-hidden')], [false, '', 'true']);
  });
});
