import { thrownText } from '@microeinhundert/effect-kit';
import { Effect } from 'effect';
import { Base64 } from 'effect/encoding';

import { ScreenshotUnreadable } from '#src/features/screenshots/model/screenshot-failures.ts';

/**
 * How much of a picture's detail is kept: text stays sharp, and a
 * pair of long pages fits into what GitHub takes of one artifact.
 */
const QUALITY = 60;

/**
 * A screenshot as a smaller WebP picture, in Base64. Fails with `ScreenshotUnreadable` where the file is no picture.
 */
export const webPicture = Effect.fn('webPicture')(function* (file: string) {
  const picture = yield* Effect.tryPromise({
    catch: (cause) => {
      return ScreenshotUnreadable.make({
        cause,
        message: `${file} could not be read as a picture: ${thrownText(cause)}`,
      });
    },
    try: () => {
      // Loaded here, since the command line starts on every commit and only this needs it.
      return import('sharp').then(({ default: sharp }) => {
        return sharp(file)
          .webp({
            quality: QUALITY,
          })
          .toBuffer();
      });
    },
  });

  return Base64.encode(picture);
});
