import { Base64 } from 'effect/encoding';

import { png } from '#src/features/images/lib/png-images.ts';

/**
 * The `src` of an image that finishes in the test document as the browser finishes one that loaded: `complete`, with a
 * `naturalWidth` of `width` and a `naturalHeight` of `height`. happy-dom finishes every `<img>` as `complete` with a
 * `naturalWidth` of 0, so a document alone cannot tell a loaded image from one that errored; it reads the size of a
 * picture from a data URL as it sets `src`, the one outcome a test can give it without replacing a global.
 */
export const loadedImageSource = (width: number, height: number): string => {
  return `data:image/png;base64,${Base64.encode(
    png({
      height,
      width,
    }),
  )}`;
};

/**
 * The `src` of an image that finishes in the test document as the browser finishes one that errored: `complete` with a
 * `naturalWidth` of 0, since the bytes of its data URL are no picture.
 */
export const erroredImageSource = 'data:image/png;base64,AAAA';
