import { Effect, Function, Number, Option, pipe, Predicate, String, Tuple } from 'effect';

import { PhotoNotEncoded } from '#src/shared/client/photo-encoding-failures.ts';

/**
 * A photo the window decoded: its size in pixels, held until it is closed (an `ImageBitmap`).
 */
export interface DecodedPhoto {
  readonly close: () => void;
  readonly height: number;
  readonly width: number;
}

/**
 * The 2D context of a canvas, as far as encoding draws on it.
 */
export type PhotoContext = Pick<OffscreenCanvasRenderingContext2D, 'drawImage'>;

/**
 * What a canvas is asked for when it encodes its image: the type and the quality, from 0 to 1.
 */
export interface PhotoBlobOptions {
  readonly quality: number;
  readonly type: string;
}

/**
 * A canvas outside the page (an `OffscreenCanvas`): its 2D context, and the image it holds as a file of a given type.
 */
export interface PhotoCanvas {
  readonly convertToBlob: (options: PhotoBlobOptions) => Promise<Blob>;
  readonly getContext: (contextId: '2d') => null | PhotoContext;
}

/**
 * The window of a widget, as far as encoding a photo uses it: the browser's image decoder and its canvas outside the
 * page, each of which an older browser lacks.
 */
export interface PhotoWindow {
  readonly createImageBitmap?: (image: Blob) => Promise<DecodedPhoto>;
  readonly OffscreenCanvas?: new (width: number, height: number) => PhotoCanvas;
}

/**
 * The image APIs encoding needs, once both are known to be there.
 */
interface PhotoEncoder {
  readonly Canvas: new (width: number, height: number) => PhotoCanvas;
  readonly decode: (image: Blob) => Promise<DecodedPhoto>;
}

/**
 * The type every encoded photo has.
 */
const JPEG = 'image/jpeg';

/**
 * The quality an encoded photo keeps, from 0 to 1.
 */
const JPEG_QUALITY = 0.9;

/**
 * The longest edge of an encoded photo, in pixels: enough for a FLUX reference.
 */
const MAX_EDGE = 2048;

/**
 * The size, in bytes, up to which a JPEG goes up as it is.
 */
const MAX_UNENCODED_BYTES = 1_500_000;

/**
 * Why a photo the window decoded went up as it was chosen.
 */
const PHOTO_NOT_DRAWN = 'The photo could not be encoded as a JPEG.';

/**
 * Why a photo went up as it was chosen when the window could not decode it.
 */
const PHOTO_NOT_DECODED = 'The photo could not be decoded.';

/**
 * The extension of a file name, from its last dot.
 */
const EXTENSION = /\.[^.]*$/u;

/**
 * The image APIs encoding needs, if the window holds both.
 */
const photoEncoder = ({ createImageBitmap, OffscreenCanvas }: PhotoWindow): Option.Option<PhotoEncoder> => {
  if (!Predicate.isFunction(createImageBitmap) || !Predicate.isFunction(OffscreenCanvas)) {
    return Option.none();
  }

  return Option.some({
    Canvas: OffscreenCanvas,
    decode: createImageBitmap,
  });
};

/**
 * Whether a photo goes up as it is: a JPEG within the byte budget.
 */
const isUploadReady = (photo: File) => {
  return photo.type === JPEG && photo.size <= MAX_UNENCODED_BYTES;
};

/**
 * The size a decoded photo is drawn at: scaled down to {@link MAX_EDGE} on its longest edge, never up.
 */
const encodedSize = ({ height, width }: DecodedPhoto) => {
  const scale = Number.min(1, MAX_EDGE / Number.max(width, height));

  return Tuple.make(Math.round(width * scale), Math.round(height * scale));
};

/**
 * The name of the encoded photo: the chosen photo's, with a `.jpg` extension.
 */
const jpegName = (name: string) => {
  return `${pipe(name, String.replace(EXTENSION, ''))}.jpg`;
};

/**
 * The failure of a canvas that could not be made, drawn on or encoded.
 */
const notDrawn = (cause: unknown) => {
  return PhotoNotEncoded.make({
    cause,
    message: PHOTO_NOT_DRAWN,
  });
};

/**
 * Draws a decoded photo at its encoded size and answers the canvas's JPEG; it fails when the window cannot make the
 * canvas, the canvas has no 2D context, or it cannot draw or encode.
 */
const drawAsJpeg = Effect.fnUntraced(function* (Canvas: PhotoEncoder['Canvas'], decoded: DecodedPhoto) {
  const [width, height] = encodedSize(decoded);

  const canvas = yield* Effect.try({
    catch: notDrawn,
    try: () => {
      return new Canvas(width, height);
    },
  });

  const context = yield* Effect.fromNullishOr(canvas.getContext('2d'));

  yield* Effect.try({
    catch: notDrawn,
    try: () => {
      context.drawImage(decoded, 0, 0, width, height);
    },
  });

  return yield* Effect.tryPromise({
    catch: notDrawn,
    try: () => {
      return canvas.convertToBlob({
        quality: JPEG_QUALITY,
        type: JPEG,
      });
    },
  });
});

/**
 * Decodes a photo, draws it scaled down and answers it as a JPEG file named after it, closing the decoded photo.
 */
const encodeThrough = Effect.fnUntraced(function* ({ Canvas, decode }: PhotoEncoder, photo: File) {
  const jpeg = yield* Effect.acquireUseRelease(
    Effect.tryPromise({
      catch: (cause) => {
        return PhotoNotEncoded.make({
          cause,
          message: PHOTO_NOT_DECODED,
        });
      },
      try: () => {
        return decode(photo);
      },
    }),
    (decoded) => {
      return drawAsJpeg(Canvas, decoded);
    },
    (decoded) => {
      return Effect.sync(() => {
        decoded.close();
      });
    },
  );

  return new File([jpeg], jpegName(photo.name), {
    lastModified: photo.lastModified,
    type: JPEG,
  });
});

/**
 * Prepares a photo the user chose for the host's upload: a JPEG within the byte budget goes up as it is, any other
 * photo is re-encoded as a JPEG at most {@link MAX_EDGE} pixels on its longest edge. A photo the window cannot decode
 * or encode, or a window without the image APIs, hands the chosen photo on as it is, so the host still decides.
 */
export const encodePhoto = (window: PhotoWindow) => {
  return (photo: File): Effect.Effect<File> => {
    if (isUploadReady(photo)) {
      return Effect.succeed(photo);
    }

    return Option.match(photoEncoder(window), {
      onNone: () => {
        return Effect.succeed(photo);
      },
      onSome: (encoder) => {
        return encodeThrough(encoder, photo).pipe(Effect.orElseSucceed(Function.constant(photo)));
      },
    });
  };
};
