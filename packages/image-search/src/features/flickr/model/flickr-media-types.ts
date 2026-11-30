import { LookupTable } from '@studio/effect-kit';
import { Function, Option, String } from 'effect';

/**
 * The file formats of the original upload the finder reads.
 */
type RasterFormat = 'gif' | 'jpeg' | 'jpg' | 'png';

/**
 * The media type of an original by the format Flickr reports it under: any other format is no snapshot.
 */
const MEDIA_TYPES = LookupTable.make<RasterFormat, string>({
  gif: 'image/gif',
  jpeg: 'image/jpeg',
  jpg: 'image/jpeg',
  png: 'image/png',
});

/**
 * The media type of a photograph whose original format Flickr leaves out: Flickr serves its sizes as JPEG.
 */
const SERVED_MEDIA_TYPE = 'image/jpeg';

/**
 * The media type of an original by the format Flickr reports, JPEG when it reports none; a reported format that is no
 * raster format has none.
 */
export const mediaTypeOfFormat = (format: Option.Option<string>) => {
  return Option.match(format, {
    onNone: Function.constant(Option.some(SERVED_MEDIA_TYPE)),
    onSome: (reported) => {
      return LookupTable.lookup(MEDIA_TYPES, String.toLowerCase(reported));
    },
  });
};
