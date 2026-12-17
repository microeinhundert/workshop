import { Array, Record } from 'effect';
import { zipSync } from 'fflate';

/**
 * An image read from its download, ready to be saved: the name it is saved under, its type and its bytes.
 */
export interface ReadImage {
  readonly bytes: Uint8Array<ArrayBuffer>;
  readonly name: string;
  readonly type: string;
}

/**
 * The name the archive of several images is saved under.
 */
const ARCHIVE_NAME = 'studio-images.zip';

/**
 * The type of the archive of several images.
 */
const ARCHIVE_TYPE = 'application/zip';

/**
 * The archive's compression level: none, since the images are compressed already and compressing them again would only
 * cost time.
 */
const STORED = 0;

/**
 * The image as a file of its own.
 */
const imageFile = (image: ReadImage) => {
  return new File([image.bytes], image.name, {
    type: image.type,
  });
};

/**
 * One ZIP archive that holds each image under its own name.
 */
const archiveFile = (images: readonly ReadImage[]) => {
  const entries = Record.fromIterableWith(images, (image) => {
    return [image.name, image.bytes];
  });

  return new File(
    [
      zipSync(entries, {
        level: STORED,
      }),
    ],
    ARCHIVE_NAME,
    {
      type: ARCHIVE_TYPE,
    },
  );
};

/**
 * The one file the browser saves for the images: the image itself when there is one, and otherwise one ZIP archive of
 * them all. A browser saves one download per click and holds back or asks about every further one, so several images
 * leave as one file.
 */
export const savedFile = (images: readonly [ReadImage, ...ReadImage[]]) => {
  const [image, ...others] = images;

  if (Array.isReadonlyArrayEmpty(others)) {
    return imageFile(image);
  }

  return archiveFile(images);
};
