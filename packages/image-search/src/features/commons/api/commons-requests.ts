import { Array, Function, Option, Struct } from 'effect';
import { HttpClientRequest } from 'effect/http';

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
 * The parameters of a file search that answers with each file's information in the same batch: bitmap files of the
 * file namespace (6) that match the words (a `nearcoord:` term among them for a place), the most recently created
 * first.
 */
const searchParameters = (query: string) => {
  return Struct.assign(FILE_PARAMETERS, {
    generator: 'search',
    gsrlimit: `${COMMONS_PAGE_SIZE}`,
    gsrnamespace: '6',
    gsrsearch: `${query} filetype:bitmap`,
    gsrsort: 'create_timestamp_desc',
  });
};

/**
 * The request of one page of a Commons file search, continuing where the last page left off (the fixed search parameters always win over the continuation), sent with the
 * identifying user agent Wikimedia asks every client for, also as `Api-User-Agent`.
 */
export const commonsSearchRequest = (search: ProviderSearch, userAgent: string) => {
  return HttpClientRequest.get(COMMONS_API, {
    headers: {
      'api-user-agent': userAgent,
      'user-agent': userAgent,
    },
    urlParams: Struct.assign(Option.getOrElse(search.continuation, Function.constant({})), searchParameters(search.query)),
  });
};
