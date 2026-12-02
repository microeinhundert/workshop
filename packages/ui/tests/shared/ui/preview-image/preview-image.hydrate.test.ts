// @vitest-environment happy-dom

import { ssr } from '@effect/ui/html/testing';
import { TestHost } from '@effect/ui/testing';
import { assert, describe, layer } from '@effect/vitest';
import { erroredImageSource, loadedImageSource } from '@microeinhundert/test-kit/features/views/lib/image-outcomes.ts';
import { Effect } from 'effect';

import { PreviewImage } from '#src/shared/ui/preview-image/preview-image.ts';
import { summer } from '#tests/helpers/preview-image-fixtures.ts';

describe('PreviewImage hydration', () => {
  layer(TestHost.layer())('an image the browser finished before the page hydrated', (it) => {
    it.effect('is marked loaded when it holds its picture', () => {
      return Effect.gen(function* () {
        const props = {
          ...summer('labelled'),
          src: loadedImageSource(320, 240),
        };

        const { container } = yield* ssr(PreviewImage, props);

        yield* TestHost.settle;

        assert.isNotNull(container.querySelector('img[data-loaded]'));
      });
    });

    it.effect('is not reported loaded when it errored: it stays an unloaded image, since no error event follows for it', () => {
      return Effect.gen(function* () {
        const props = {
          ...summer('labelled'),
          src: erroredImageSource,
        };

        const { container } = yield* ssr(PreviewImage, props);

        yield* TestHost.settle;

        assert.isNotNull(container.querySelector('img'));
        assert.isNull(container.querySelector('img[data-loaded]'));
      });
    });
  });
});
