// @vitest-environment happy-dom
import { assert, describe, it, onTestFinished } from '@effect/vitest';
import { type ComponentView, renderScoped } from '@studio/test-kit/component-views.ts';
import { Array, Effect } from 'effect';
import { createElement } from 'remix/component';
import { render } from 'remix/component/test';

import { previewSourceSet } from '#src/shared/lib/preview-images.ts';
import { PreviewImage } from '#src/shared/ui/preview-image/preview-image.tsx';
import { type PreviewLayout, previewSizes } from '#src/shared/ui/preview-sizes.ts';

/**
 * A gallery preview link as the server presents it.
 */
const GALLERY_PREVIEW = 'https://studio.example/image/draft/job?view=gallery&width=480';

/**
 * The attributes of the rendered image that select and size its rendition.
 */
const imageSources = (view: ComponentView) => {
  return Array.map(['src', 'srcset', 'sizes', 'width', 'height'], (name) => {
    return view.$('img')?.getAttribute(name);
  });
};

describe('Preview image', () => {
  it('offers the gallery renditions of the presented preview at the gallery sizes', () => {
    const view = render(
      createElement(PreviewImage, {
        alt: 'Preview',
        src: GALLERY_PREVIEW,
        variant: 'gallery',
      }),
    );

    onTestFinished(view.cleanup);

    assert.deepStrictEqual(imageSources(view), [
      GALLERY_PREVIEW,
      previewSourceSet(GALLERY_PREVIEW, 'gallery'),
      previewSizes({
        variant: 'gallery',
      }),
      null,
      null,
    ]);
  });

  it('reserves the native size of a result preview', () => {
    const layout: PreviewLayout = {
      height: 1024,
      variant: 'result',
      width: 768,
    };

    const view = render(
      createElement(PreviewImage, {
        ...layout,
        alt: 'Result',
        src: '/image?view=detail&width=960',
      }),
    );

    onTestFinished(view.cleanup);

    assert.deepStrictEqual(imageSources(view), ['/image?view=detail&width=960', previewSourceSet('/image', 'detail'), previewSizes(layout), '768', '1024']);
  });

  it('shows the placeholder while there is no image', () => {
    const view = render(
      createElement(PreviewImage, {
        alt: 'Preview',
        placeholder: 'Generating',
        src: undefined,
        variant: 'gallery',
      }),
    );

    onTestFinished(view.cleanup);

    assert.isNull(view.$('img'));
    assert.strictEqual(view.$('span')?.textContent, 'Generating');
  });

  it.effect('explains that the preview is unavailable once the image fails to load', () => {
    return Effect.gen(function* () {
      const view = yield* renderScoped(
        createElement(PreviewImage, {
          alt: 'Member',
          placeholder: 'Generating',
          src: '/image?view=detail&width=960',
          variant: 'detail',
        }),
      );

      yield* Effect.promise(() => {
        return view.act(() => {
          view.$('img')?.dispatchEvent(new Event('error'));
        });
      });

      assert.isNull(view.$('img'));
      assert.strictEqual(view.$('span')?.textContent, 'Preview unavailable. You can still download the original.');
    });
  });
});
