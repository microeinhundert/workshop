import { thrownText, ToolFailed } from '@microeinhundert/effect-kit';
import { Effect, Equal, FileSystem } from 'effect';
import { Base64 } from 'effect/encoding';

import { PictureUnreadable } from '#src/shared/model/picture-failures.ts';

/**
 * The first bytes of every PNG, in Base64.
 */
const PNG_SIGNATURE = 'iVBORw0KGgo=';

/**
 * How many bytes the signature of a PNG has.
 */
const SIGNATURE_LENGTH = 8;

/**
 * How much of a picture's detail is kept: text stays sharp, and two long pages fit into one artifact.
 */
const QUALITY = 60;

/**
 * The bytes of a PNG file. Fails with `ToolFailed` where the file is anything else, so
 * that a link to another file, or a format with a riskier decoder, is never opened.
 */
const pngBytes = Effect.fnUntraced(function* (file: string) {
  const fileSystem = yield* FileSystem.FileSystem;
  const bytes = yield* fileSystem.readFile(file);
  const signature = Base64.encode(bytes.subarray(0, SIGNATURE_LENGTH));

  if (!Equal.equals(signature, PNG_SIGNATURE)) {
    return yield* ToolFailed.make({
      message: `${file} is no PNG.`,
      output: '',
    });
  }

  return bytes;
});

/**
 * A PNG file as a smaller WebP picture, in Base64. Fails with `ToolFailed`
 * where the file is no PNG, and with `PictureUnreadable` where it cannot be decoded.
 */
export const webPicture = Effect.fn('webPicture')(function* (file: string) {
  const bytes = yield* pngBytes(file);

  const picture = yield* Effect.tryPromise({
    catch: (cause) => {
      return PictureUnreadable.make({
        cause,
        message: `${file} could not be read as a picture: ${thrownText(cause)}`,
      });
    },
    try: () => {
      // Loaded here, since a command line that starts on every commit imports this package.
      return import('sharp').then(({ default: sharp }) => {
        return sharp(bytes)
          .webp({
            quality: QUALITY,
          })
          .toBuffer();
      });
    },
  });

  return Base64.encode(picture);
});
