import { Function, Option, pipe, Record, Redacted, String } from 'effect';
import { HttpClientRequest } from 'effect/http';

import type { ProviderSearch } from '#src/shared/model/snapshot-provider.ts';

/**
 * The Openverse API's image search endpoint, version 1.
 */
const OPENVERSE_IMAGES = 'https://api.openverse.org/v1/images/';

/**
 * The Openverse API's OAuth2 token endpoint.
 */
const OPENVERSE_TOKEN = 'https://api.openverse.org/v1/auth_tokens/token/';

/**
 * How many images one search asks for: the most an anonymous client may ask for, so every search is the same size
 * whether the client is registered or not.
 */
export const OPENVERSE_PAGE_SIZE = 20;

/**
 * The licences the finder can ever pass (`cc0`, `pdm`, `by`, `by-sa`, and the noncommercial `by-nc` and `by-nc-sa`),
 * which keeps the no-derivatives ones from filling a page only to be dropped.
 */
const LICENCES = 'cc0,pdm,by,by-sa,by-nc,by-nc-sa';

/**
 * The raster file extensions the finder reads.
 */
const EXTENSIONS = 'jpg,jpeg,png,webp,gif';

/**
 * The page a search asks for: the one its continuation names, or the first.
 */
const FIRST_PAGE = '1';

/**
 * The name of the parameter that holds the words to search for.
 */
const QUERY_PARAMETER = 'q';

/**
 * The CirrusSearch keyword that limits a search to a circle around a coordinate, which Openverse has no counterpart of.
 */
const NEARCOORD = /\bnearcoord:\S+\s*/gu;

/**
 * The words of a search as Openverse reads them: the CirrusSearch keyword `nearcoord:` is dropped, and the alternatives
 * its synonym groups write with ` OR ` are joined with `|`, as Openverse's simple query syntax does. Quoted phrases and
 * groups mean the same in both.
 */
const openverseWords = (query: string) => {
  return pipe(query, String.replaceAll(NEARCOORD, ''), String.replaceAll(' OR ', ' | '), String.trim);
};

/**
 * The parameters of an image search: photographs under the licences above, in the extensions above, the sensitive
 * results left out by Openverse's default.
 */
const searchParameters = (search: ProviderSearch) => {
  return {
    category: 'photograph',
    extension: EXTENSIONS,
    license: LICENCES,
    page: Option.match(search.continuation, {
      onNone: Function.constant(FIRST_PAGE),
      onSome: (continuation) => {
        return continuation.page ?? FIRST_PAGE;
      },
    }),
    page_size: `${OPENVERSE_PAGE_SIZE}`,
    ...Record.singleton(QUERY_PARAMETER, openverseWords(search.query)),
  };
};

/**
 * The request as the registered client when it holds a token, and anonymously otherwise.
 */
const asClient = (request: HttpClientRequest.HttpClientRequest, token: Option.Option<Redacted.Redacted>) => {
  return Option.match(token, {
    onNone: Function.constant(request),
    onSome: (bearer) => {
      return HttpClientRequest.bearerToken(request, bearer);
    },
  });
};

/**
 * The request of one page of an Openverse image search, as the registered client when it holds a token and anonymously
 * otherwise.
 */
export const openverseSearchRequest = (search: ProviderSearch, token: Option.Option<Redacted.Redacted>) => {
  return asClient(
    HttpClientRequest.get(OPENVERSE_IMAGES, {
      urlParams: searchParameters(search),
    }),
    token,
  );
};

/**
 * The request of one image by its Openverse id (`/v1/images/<uuid>/`), as the registered client when it holds a token
 * and anonymously otherwise.
 */
export const openverseDetailRequest = (uuid: string, token: Option.Option<Redacted.Redacted>) => {
  return asClient(HttpClientRequest.get(`${OPENVERSE_IMAGES}${uuid}/`), token);
};

/**
 * The request that exchanges the client credentials for a token (the OAuth2 `client_credentials` grant).
 */
export const openverseTokenRequest = (clientId: Redacted.Redacted, clientSecret: Redacted.Redacted) => {
  return HttpClientRequest.bodyUrlParams(HttpClientRequest.post(OPENVERSE_TOKEN), {
    client_id: Redacted.value(clientId),
    client_secret: Redacted.value(clientSecret),
    grant_type: 'client_credentials',
  });
};
