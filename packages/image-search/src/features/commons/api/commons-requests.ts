import { Array, Function, Option, pipe, String, Struct } from 'effect';
import { HttpClientRequest } from 'effect/http';

import type { GeoBox } from '#src/shared/model/geography/geo-point.ts';
import type { SnapshotId } from '#src/shared/model/snapshot-id.ts';
import type { ProviderSearch } from '#src/shared/model/snapshot-provider.ts';

/**
 * The Commons API endpoint.
 */
const COMMONS_API = 'https://commons.wikimedia.org/w/api.php';

/**
 * How many files one search asks for: the most a page of the gallery needs before its filters.
 */
export const COMMONS_PAGE_SIZE = 50;

/**
 * The width in pixels Commons renders each file's preview at.
 */
const PREVIEW_WIDTH = 640;

/**
 * The extended metadata a search reads: the photograph's name, its creator, its licence (the template code, short name and
 * address), its categories and description, which tell how it was made, its capture date as its description
 * states it, and the GPS position its camera recorded. The upload time (`DateTime`) is left out, since it is no capture
 * date, and so is the depicted place (`ObjectLatitude`, `ObjectLongitude`), since it is no camera location.
 */
const METADATA_FIELDS = ['Artist', 'Categories', 'DateTimeOriginal', 'GPSLatitude', 'GPSLongitude', 'ImageDescription', 'License', 'LicenseShortName', 'LicenseUrl', 'ObjectName'];

/**
 * The width in pixels Commons renders a file's preview at for its detail: large enough to fit a window.
 */
const DETAIL_PREVIEW_WIDTH = 1600;

/**
 * The extended metadata a file's detail reads besides a search's: the attribution its creator requires and the
 * restrictions its page states on reuse.
 */
const DETAIL_METADATA_FIELDS = [...METADATA_FIELDS, 'Attribution', 'Restrictions'];

/**
 * The prefix of a snapshot id that names Commons, before the page id.
 */
const ID_PREFIX = 'commons:';

/**
 * What every search asks for of each file it finds, in the same batch: its size, media type, addresses, preview,
 * extended metadata, its own metadata and all its coordinates (`type`, `name` and `globe` too, to tell the camera's
 * from the depicted place's).
 */
const FILE_PARAMETERS = {
  action: 'query',
  colimit: 'max',
  coprimary: 'all',
  coprop: 'globe|name|type',
  format: 'json',
  formatversion: '2',
  iiextmetadatafilter: Array.join(METADATA_FIELDS, '|'),
  iiprop: 'commonmetadata|extmetadata|mime|size|url',
  iiurlwidth: `${PREVIEW_WIDTH}`,
  prop: 'imageinfo|coordinates',
};

/**
 * The parameters of a search of the file namespace (6) for bitmap files that match the words, the most recently created
 * first.
 */
const wordParameters = (query: string) => {
  return {
    generator: 'search',
    gsrlimit: `${COMMONS_PAGE_SIZE}`,
    gsrnamespace: '6',
    gsrsearch: `${query} filetype:bitmap`,
    gsrsort: 'create_timestamp_desc',
  };
};

/**
 * The headers that identify the Studio to Wikimedia, as its policy asks: the user agent, also as `Api-User-Agent`.
 */
const identifying = (userAgent: string) => {
  return {
    'api-user-agent': userAgent,
    'user-agent': userAgent,
  };
};

/**
 * The parameters of a geosearch of the file namespace (6) for the files with a coordinate in a box (`top|left|bottom|right`),
 * the camera's or the depicted place's, which the finder tells apart after the answer. A geosearch holds no words and
 * has no continuation.
 */
const boxParameters = (box: GeoBox) => {
  return {
    generator: 'geosearch',
    ggsbbox: `${box.north}|${box.west}|${box.south}|${box.east}`,
    ggslimit: `${COMMONS_PAGE_SIZE}`,
    ggsnamespace: '6',
    ggsprimary: 'all',
  };
};

/**
 * The parameters of a file search that answers with each file's information in the same batch: a geosearch of the
 * area when the search names one, else a search of the words.
 */
const searchParameters = (search: ProviderSearch) => {
  return Struct.assign(
    FILE_PARAMETERS,
    Option.match(search.area, {
      onNone: () => {
        return wordParameters(search.query);
      },
      onSome: boxParameters,
    }),
  );
};

/**
 * The parameters of the request for one file by its page id: what a search asks of a file, with its upload time, a
 * large preview and the metadata only the detail reads.
 */
const detailParameters = (file: string) => {
  return Struct.assign(FILE_PARAMETERS, {
    iiextmetadatafilter: Array.join(DETAIL_METADATA_FIELDS, '|'),
    iiprop: 'commonmetadata|extmetadata|mime|size|timestamp|url',
    iiurlwidth: `${DETAIL_PREVIEW_WIDTH}`,
    pageids: file,
  });
};

/**
 * The request of one page of a Commons file search, continuing where the last page left off (the fixed search parameters always win over the continuation), sent with the
 * identifying user agent Wikimedia asks every client for, also as `Api-User-Agent`.
 */
export const commonsSearchRequest = (search: ProviderSearch, userAgent: string) => {
  return HttpClientRequest.get(COMMONS_API, {
    headers: identifying(userAgent),
    urlParams: Struct.assign(Option.getOrElse(search.continuation, Function.constant({})), searchParameters(search)),
  });
};

/**
 * The request of the information of one file by the page id its snapshot id names, with the same identifying headers.
 */
export const commonsDetailRequest = (id: SnapshotId, userAgent: string) => {
  return HttpClientRequest.get(COMMONS_API, {
    headers: identifying(userAgent),
    urlParams: detailParameters(pipe(id, String.slice(ID_PREFIX.length))),
  });
};
