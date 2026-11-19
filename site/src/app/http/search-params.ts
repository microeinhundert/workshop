import { Option, String } from 'effect';
import { Url, UrlParams } from 'effect/http';

/**
 * A query parameter's first value, or `undefined` when it is absent.
 */
export const searchParam = (url: URL, name: string) => {
  return Option.getOrUndefined(UrlParams.getFirst(Url.urlParams(url), name));
};

/**
 * A query parameter's first value, treating an empty value like an absent one.
 */
export const nonEmptySearchParam = (url: URL, name: string) => {
  return Option.filter(UrlParams.getFirst(Url.urlParams(url), name), String.isNonEmpty);
};
