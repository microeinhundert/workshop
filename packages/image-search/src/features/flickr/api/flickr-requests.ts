import { Array, Function, Option, Redacted } from 'effect';
import { HttpClientRequest } from 'effect/http';

import type { FlickrPhotoId } from '#src/features/flickr/model/flickr-responses.ts';
import type { FlickrWords } from '#src/features/flickr/model/flickr-words.ts';
import type { CaptureWindow } from '#src/shared/model/capture-window.ts';
import type { ProviderContinuation } from '#src/shared/model/snapshot-provider.ts';

/**
 * Flickr's REST endpoint.
 */
const FLICKR_REST = 'https://api.flickr.com/services/rest/';

/**
 * How many photographs one search asks for.
 */
export const FLICKR_PAGE_SIZE = 50;

/**
 * The page a search asks for when it has no continuation.
 */
const FIRST_PAGE = '1';

/**
 * The extras a search asks for with each photograph: the taken date and its granularity, the geotag, the licence, the
 * owner's name, the tags, the medium size's address, the original's size and its format.
 */
const SEARCH_EXTRAS = 'date_taken,geo,license,owner_name,tags,url_m,o_dims,original_format';

/**
 * What a search holds to: photographs only (`content_type` 1 and `media` photos), most recently taken first.
 */
const PHOTOS_ONLY = {
  content_type: '1',
  media: 'photos',
  sort: 'date-taken-desc',
};

/**
 * The time of day that opens the first day of the capture window.
 */
const START_OF_DAY = '00:00:00';

/**
 * The time of day that closes the last day of the capture window.
 */
const END_OF_DAY = '23:59:59';

/**
 * The parameters of a search besides the method and the key: the capture-date bounds of the window, the licences, the
 * words and the area, and the page.
 */
export interface FlickrSearchParameters {
  readonly continuation: Option.Option<ProviderContinuation>;
  readonly licenceIds: string;
  readonly window: CaptureWindow;
  readonly words: FlickrWords;
}

/**
 * The request of one Flickr method, as a `POST` whose form body carries the method, the answer format and the key: the key
 * is in no address, so no log, trace, error message or cache key holds it, and the answer is never cached under it.
 */
const methodRequest = (method: string, key: Redacted.Redacted, parameters: { readonly [Name in string]: string }) => {
  return HttpClientRequest.bodyUrlParams(HttpClientRequest.post(FLICKR_REST), {
    ...parameters,
    api_key: Redacted.value(key),
    format: 'json',
    method,
    nojsoncallback: '1',
  });
};

/**
 * The tags of a search as Flickr's parameters: any of them may match; none without tags.
 */
const tagParameters = (tags: readonly string[]) => {
  if (Array.isReadonlyArrayEmpty(tags)) {
    return {};
  }

  return {
    tag_mode: 'any',
    tags: Array.join(tags, ','),
  };
};

/**
 * The words of a search as Flickr's parameters: `text`, the `tags` of which any may match, and the `bbox` of the area.
 */
const wordParameters = (words: FlickrWords) => {
  return {
    text: words.text,
    ...tagParameters(words.tags),
    ...Option.match(words.bbox, {
      onNone: Function.constant({}),
      onSome: (bbox) => {
        return {
          bbox,
        };
      },
    }),
  };
};

/**
 * The request of one page of a Flickr photo search.
 */
export const flickrSearchRequest = (key: Redacted.Redacted, search: FlickrSearchParameters) => {
  return methodRequest('flickr.photos.search', key, {
    ...PHOTOS_ONLY,
    ...wordParameters(search.words),
    extras: SEARCH_EXTRAS,
    license: search.licenceIds,
    max_taken_date: `${search.window.last} ${END_OF_DAY}`,
    min_taken_date: `${search.window.first} ${START_OF_DAY}`,
    page: Option.match(search.continuation, {
      onNone: Function.constant(FIRST_PAGE),
      onSome: (continuation) => {
        return continuation.page ?? FIRST_PAGE;
      },
    }),
    per_page: `${FLICKR_PAGE_SIZE}`,
  });
};

/**
 * The request of Flickr's list of licences.
 */
export const flickrLicencesRequest = (key: Redacted.Redacted) => {
  return methodRequest('flickr.photos.licenses.getInfo', key, {});
};

/**
 * The request of one photograph by one of the methods that take its id (`getInfo`, `getExif`, `getSizes`).
 */
export const flickrPhotoRequest = (method: 'flickr.photos.getExif' | 'flickr.photos.getInfo' | 'flickr.photos.getSizes', key: Redacted.Redacted, photoId: FlickrPhotoId) => {
  return methodRequest(method, key, {
    photo_id: photoId,
  });
};
