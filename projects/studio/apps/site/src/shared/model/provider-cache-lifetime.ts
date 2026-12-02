import { Duration, Function, Option, pipe, Predicate, Result } from 'effect';
import { Url } from 'effect/http';

/**
 * How long a provider's search answer stays cached: 10 minutes.
 */
export const SEARCH_CACHE_LIFETIME = Duration.minutes(10);

/**
 * How long a provider's answer about one photograph stays cached: 24 hours.
 */
export const DETAIL_CACHE_LIFETIME = Duration.hours(24);

/**
 * The path of an Openverse request for one image: `/v1/images/<uuid>/`.
 */
const OPENVERSE_IMAGE_PATH = /^\/v1\/images\/[0-9a-f-]{36}\/?$/u;

/**
 * Whether a request asks Openverse for one image by its id.
 */
const isOpenverseImage = (url: URL) => {
  return OPENVERSE_IMAGE_PATH.test(url.pathname);
};

/**
 * Whether a request asks Commons about files by page ids or titles instead of searching.
 */
const isCommonsFiles = (url: URL) => {
  return url.searchParams.has('pageids') || url.searchParams.has('titles');
};

/**
 * Whether a request asks about one photograph.
 */
const isDetail: Predicate.Predicate<URL> = pipe(isOpenverseImage, Predicate.or(isCommonsFiles));

/**
 * How long the answer to a provider request stays cached: {@link DETAIL_CACHE_LIFETIME} for one photograph, and
 * {@link SEARCH_CACHE_LIFETIME} for anything else.
 */
export const providerCacheLifetime = (address: string): Duration.Duration => {
  return pipe(
    Url.fromString(address),
    Result.getSuccess,
    Option.filter(isDetail),
    Option.match({
      onNone: Function.constant(SEARCH_CACHE_LIFETIME),
      onSome: Function.constant(DETAIL_CACHE_LIFETIME),
    }),
  );
};
