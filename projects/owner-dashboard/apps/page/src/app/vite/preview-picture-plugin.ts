import { NodeServices } from '@effect/platform-node';
import { mapLook, type Scheme } from '@microeinhundert/flow-map/image';
import { Array, Cause, Effect } from 'effect';
import sharp from 'sharp';
import type { Plugin } from 'vite-plus';

import { previewPicture } from '#src/app/vite/preview-picture.ts';

/**
 * The schemes the page has a picture for.
 */
const SCHEMES: readonly Scheme[] = ['light', 'dark'];

/**
 * Draws the picture for a scheme as a PNG. One that cannot be drawn is a mistake in it, and ends the build.
 */
const drawnPicture = Effect.fn('drawnPicture')(function* (scheme: Scheme) {
  const look = yield* mapLook(scheme);

  const source = yield* Effect.tryPromise({
    catch: Cause.die,
    try: () => {
      return sharp(new TextEncoder().encode(previewPicture(look)))
        .png()
        .toBuffer();
    },
  }).pipe(Effect.catch(Effect.failCause));

  return {
    scheme,
    source,
  };
});

/**
 * Draws the picture for every scheme.
 */
const drawnPictures = Effect.forEach(SCHEMES, drawnPicture, {
  concurrency: 'unbounded',
});

/**
 * The Vite plugin that draws the preview pictures of the page, which Claude shows on the page's card: it takes no
 * screenshot of a page with a database. They are drawn as the page is built, so they keep to the colours of the map.
 * Vite calls the hook outside any application runtime, so it starts its own effect and hands Vite the promise.
 */
export const previewPicturePlugin = (): Plugin => {
  return {
    apply: 'build',
    generateBundle() {
      return drawnPictures.pipe(
        Effect.map(
          Array.forEach(({ scheme, source }) => {
            this.emitFile({
              // The name `index.html` gives, so it holds no hash.
              fileName: `preview-${scheme}.png`,
              source,
              type: 'asset',
            });
          }),
        ),
        Effect.provide(NodeServices.layer),
        Effect.runPromise,
      );
    },
    name: 'preview-picture',
  };
};
