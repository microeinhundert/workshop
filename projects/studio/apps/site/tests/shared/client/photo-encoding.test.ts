import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, MutableRef, String } from 'effect';

import { type DecodedPhoto, encodePhoto, type PhotoBlobOptions, type PhotoContext, type PhotoWindow } from '#src/shared/client/photo-encoding.ts';

/**
 * A photo from a phone's gallery: a large HEIC, as the picker hands it over.
 */
const GALLERY_PHOTO = new File([String.repeat('heic', 1_000_000)], 'IMG_0001.HEIC', {
  lastModified: 1_700_000_000_000,
  type: 'image/heic',
});

/**
 * A JPEG small enough to go up as it is.
 */
const SMALL_JPEG = new File(['jpeg'], 'portrait.jpg', {
  type: 'image/jpeg',
});

/**
 * What a fake window saw while it encoded a photo: the size of each canvas, the size of each drawing, and whether the
 * decoded photo was closed.
 */
interface Drawing {
  readonly canvases: MutableRef.MutableRef<readonly (readonly number[])[]>;
  readonly closed: MutableRef.MutableRef<boolean>;
  readonly drawn: MutableRef.MutableRef<readonly (readonly number[])[]>;
}

/**
 * How a fake window decodes and draws: the size every photo decodes at, and whether its canvases have a 2D context.
 */
interface FakeImages {
  readonly drawable: boolean;
  readonly height: number;
  readonly width: number;
}

/**
 * A window that decodes every photo at the given size and encodes a canvas as a JPEG of a few bytes, recording what it
 * did in the drawing.
 */
const encodingWindow = (drawing: Drawing, { drawable, height, width }: FakeImages): PhotoWindow => {
  const context: PhotoContext = {
    drawImage: (_image: CanvasImageSource, ...coordinates: readonly number[]) => {
      MutableRef.update(drawing.drawn, Array.append(Array.takeRight(coordinates, 2)));
    },
  };

  return {
    createImageBitmap: () => {
      const decoded: DecodedPhoto = {
        close: () => {
          MutableRef.set(drawing.closed, true);
        },
        height,
        width,
      };

      return Promise.resolve(decoded);
    },
    OffscreenCanvas: class {
      /**
       * Records the size of the canvas.
       */
      constructor(canvasWidth: number, canvasHeight: number) {
        MutableRef.update(drawing.canvases, Array.append([canvasWidth, canvasHeight]));
      }

      /**
       * Encodes the canvas as a few bytes of the asked type.
       */
      convertToBlob({ type }: PhotoBlobOptions) {
        return Promise.resolve(
          new Blob(['jpeg'], {
            type,
          }),
        );
      }

      /**
       * The context the window draws with, when its canvases are drawable.
       */
      getContext(): null | PhotoContext {
        if (!drawable) {
          return null;
        }

        return context;
      }
    },
  };
};

/**
 * A drawing before anything is encoded.
 */
const emptyDrawing = (): Drawing => {
  return {
    canvases: MutableRef.make<readonly (readonly number[])[]>([]),
    closed: MutableRef.make(false),
    drawn: MutableRef.make<readonly (readonly number[])[]>([]),
  };
};

/**
 * A phone photo in landscape, larger than an encoded photo.
 */
const LANDSCAPE: FakeImages = {
  drawable: true,
  height: 3024,
  width: 4032,
};

describe('encodePhoto', () => {
  it.effect('re-encodes a large photo as a JPEG named after it, scaled to 2048 px on its longest edge', () => {
    return Effect.gen(function* () {
      const drawing = emptyDrawing();

      const encoded = yield* encodePhoto(encodingWindow(drawing, LANDSCAPE))(GALLERY_PHOTO);

      assert.strictEqual(encoded.name, 'IMG_0001.jpg');
      assert.strictEqual(encoded.type, 'image/jpeg');
      assert.strictEqual(encoded.lastModified, GALLERY_PHOTO.lastModified);
      assert.deepStrictEqual(MutableRef.get(drawing.canvases), [[2048, 1536]]);
      assert.deepStrictEqual(MutableRef.get(drawing.drawn), [[2048, 1536]]);
    });
  });

  it.effect('keeps the size of a photo within 2048 px', () => {
    return Effect.gen(function* () {
      const drawing = emptyDrawing();

      yield* encodePhoto(
        encodingWindow(drawing, {
          drawable: true,
          height: 1600,
          width: 1200,
        }),
      )(GALLERY_PHOTO);

      assert.deepStrictEqual(MutableRef.get(drawing.canvases), [[1200, 1600]]);
    });
  });

  it.effect('closes the decoded photo once it is encoded', () => {
    return Effect.gen(function* () {
      const drawing = emptyDrawing();

      yield* encodePhoto(encodingWindow(drawing, LANDSCAPE))(GALLERY_PHOTO);

      assert.isTrue(MutableRef.get(drawing.closed));
    });
  });

  it.effect('hands a small JPEG on as it is', () => {
    return Effect.gen(function* () {
      const drawing = emptyDrawing();

      const encoded = yield* encodePhoto(encodingWindow(drawing, LANDSCAPE))(SMALL_JPEG);

      assert.strictEqual(encoded, SMALL_JPEG);
      assert.deepStrictEqual(MutableRef.get(drawing.canvases), []);
    });
  });

  it.effect('hands the photo on as it is from a window without the image APIs', () => {
    return Effect.gen(function* () {
      const encoded = yield* encodePhoto({})(GALLERY_PHOTO);

      assert.strictEqual(encoded, GALLERY_PHOTO);
    });
  });

  it.effect('hands a photo the window cannot decode on as it is', () => {
    return Effect.gen(function* () {
      const window: PhotoWindow = {
        ...encodingWindow(emptyDrawing(), LANDSCAPE),
        createImageBitmap: () => {
          return Promise.reject(new DOMException('The source image could not be decoded.', 'InvalidStateError'));
        },
      };

      const encoded = yield* encodePhoto(window)(GALLERY_PHOTO);

      assert.strictEqual(encoded, GALLERY_PHOTO);
    });
  });

  it.effect('hands the photo on as it is when the window cannot make a canvas', () => {
    return Effect.gen(function* () {
      const window: PhotoWindow = {
        ...encodingWindow(emptyDrawing(), LANDSCAPE),
        OffscreenCanvas: class {
          /**
           * Refuses a canvas of the asked size.
           */
          constructor() {
            throw new RangeError('The canvas is too large.');
          }

          /**
           * Encodes nothing, since no canvas is made.
           */
          convertToBlob() {
            return Promise.resolve(new Blob([]));
          }

          /**
           * Has no context, since no canvas is made.
           */
          getContext() {
            return null;
          }
        },
      };

      const encoded = yield* encodePhoto(window)(GALLERY_PHOTO);

      assert.strictEqual(encoded, GALLERY_PHOTO);
    });
  });

  it.effect('hands the photo on as it is when the canvas cannot draw it, and closes the decoded photo', () => {
    return Effect.gen(function* () {
      const drawing = emptyDrawing();

      const window: PhotoWindow = {
        ...encodingWindow(drawing, LANDSCAPE),
        OffscreenCanvas: class {
          /**
           * Encodes the canvas as a few bytes.
           */
          convertToBlob() {
            return Promise.resolve(new Blob(['jpeg']));
          }

          /**
           * A context that cannot draw the decoded photo.
           */
          getContext(): PhotoContext {
            return {
              drawImage: () => {
                throw new DOMException('The image source is detached.', 'InvalidStateError');
              },
            };
          }
        },
      };

      const encoded = yield* encodePhoto(window)(GALLERY_PHOTO);

      assert.strictEqual(encoded, GALLERY_PHOTO);
      assert.isTrue(MutableRef.get(drawing.closed));
    });
  });

  it.effect('hands the photo on as it is when the canvas has no 2D context, and closes the decoded photo', () => {
    return Effect.gen(function* () {
      const drawing = emptyDrawing();

      const encoded = yield* encodePhoto(
        encodingWindow(drawing, {
          ...LANDSCAPE,
          drawable: false,
        }),
      )(GALLERY_PHOTO);

      assert.strictEqual(encoded, GALLERY_PHOTO);
      assert.isTrue(MutableRef.get(drawing.closed));
    });
  });
});
