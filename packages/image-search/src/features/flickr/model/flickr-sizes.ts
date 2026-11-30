import { Array, Boolean, Function, Option, Order, pipe } from 'effect';

import { isFlickrImageUrl } from '#src/features/flickr/model/flickr-image-hosts.ts';
import { mediaTypeOfFormat } from '#src/features/flickr/model/flickr-media-types.ts';
import type { FlickrInfoResponse, FlickrSizesResponse } from '#src/features/flickr/model/flickr-responses.ts';

/**
 * One size of a photograph, as `getSizes` lists it.
 */
type FlickrSize = FlickrSizesResponse['sizes']['size'][number];

/**
 * The widest preview a detail asks for, in pixels.
 */
const PREVIEW_WIDTH = 1600;

/**
 * The label `getSizes` gives the original upload, which it lists only for a photograph whose owner allows downloads.
 */
const ORIGINAL_LABEL = 'Original';

/**
 * The value of the `candownload` flags that allows a download.
 */
const DOWNLOAD_ALLOWED = 1;

/**
 * The extension that ends a size's file address.
 */
const FILE_EXTENSION = /\.([A-Za-z]+)$/u;

/**
 * Orders sizes by their area.
 */
const BY_AREA = Order.mapInput(Order.Number, (size: FlickrSize) => {
  return size.width * size.height;
});

/**
 * The sizes on a host the gallery allows.
 */
const shownSizesOf = (sizes: FlickrSizesResponse) => {
  return Array.filter(sizes.sizes.size, (size) => {
    return isFlickrImageUrl(size.source) && size.width > 0;
  });
};

/**
 * The preview of a detail: the largest size within {@link PREVIEW_WIDTH} pixels.
 */
export const previewOf = (sizes: FlickrSizesResponse) => {
  return pipe(
    shownSizesOf(sizes),
    Array.filter((size) => {
      return size.width <= PREVIEW_WIDTH;
    }),
    Array.sort(BY_AREA),
    Array.last,
    Option.map((size) => {
      return {
        height: size.height,
        url: size.source,
        width: size.width,
      };
    }),
  );
};

/**
 * The original upload's size, as `getSizes` lists it, when it lists one.
 */
const originalSizeOf = (sizes: FlickrSizesResponse) => {
  return Array.findFirst(shownSizesOf(sizes), (size) => {
    return size.label === ORIGINAL_LABEL;
  });
};

/**
 * The size a detail describes as the original: the original upload when it is listed, else the largest size.
 */
export const describedSizeOf = (sizes: FlickrSizesResponse) => {
  return Option.orElse(originalSizeOf(sizes), () => {
    return pipe(shownSizesOf(sizes), Array.sort(BY_AREA), Array.last);
  });
};

/**
 * The media type of a size's file, by the extension its address ends in; JPEG without one, as Flickr serves its sizes.
 */
export const mediaTypeOfSize = (size: FlickrSize) => {
  return mediaTypeOfFormat(pipe(Option.fromNullOr(FILE_EXTENSION.exec(size.source)), Option.flatMap(Array.get(1))));
};

/**
 * The download variant: the original upload's address, only when the owner allows downloads in both `getInfo` and
 * `getSizes`. An original's address alone, which `getSizes` may list, allows nothing.
 */
export const downloadOf = (info: FlickrInfoResponse, sizes: FlickrSizesResponse) => {
  const isAllowed = Boolean.every([info.photo.usage.candownload === DOWNLOAD_ALLOWED, sizes.sizes.candownload === DOWNLOAD_ALLOWED]);

  return pipe(
    Option.filter(originalSizeOf(sizes), Function.constant(isAllowed)),
    Option.map((size) => {
      return {
        url: size.source,
      };
    }),
  );
};
