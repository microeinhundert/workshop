import { Effect, Function, Option, Stream, Tuple } from 'effect';
import { HttpClientRequest, type HttpClientResponse } from 'effect/http';

import type { GitHubConnection } from '#src/shared/api/github-connection.ts';
import { exchange, type GitHubCall, onSuccess, unreadable } from '#src/shared/api/github-rest.ts';

/**
 * Reads a value from an answer, or says why the answer holds none.
 */
type AnswerDecoder<Value> = (response: HttpClientResponse.HttpClientResponse) => Effect.Effect<
  Value,
  {
    readonly message: string;
  }
>;

/**
 * A read of the repository: a GET with the given address and what release-kit was doing.
 */
export const readCall = (url: string, doing: string, permission: string): GitHubCall => {
  return {
    doing,
    permission,
    request: HttpClientRequest.get(url),
  };
};

/**
 * A call with query parameters set on its request.
 */
export const withParams = (call: GitHubCall, params: { readonly [Name in string]: string }): GitHubCall => {
  return {
    ...call,
    request: HttpClientRequest.setUrlParams(call.request, params),
  };
};

/**
 * Sends a call and reads its answer with a decoder, a refusal failing with its fix.
 */
export const sendRead = <Value>(connection: GitHubConnection, call: GitHubCall, decode: AnswerDecoder<Value>) => {
  return exchange(
    connection,
    call,
    onSuccess(call, (response) => {
      return Effect.mapError(decode(response), unreadable(call.doing));
    }),
  );
};

/**
 * Sends a write and reads nothing of its success.
 */
export const sendWrite = (connection: GitHubConnection, call: GitHubCall) => {
  return exchange(connection, call, onSuccess(call, Function.constant(Effect.void)));
};

/**
 * The most items a page of a GitHub listing holds.
 */
const PER_PAGE = 100;

/**
 * Every item of a listing, page by page until a page holds fewer than {@link PER_PAGE} items.
 */
const allPages = <Item, Failure>(page: (number: number) => Effect.Effect<readonly Item[], Failure>) => {
  const pages = Stream.paginate(1, (number: number) => {
    return Effect.map(page(number), (items) => {
      const next = items.length < PER_PAGE ? Option.none<number>() : Option.some(number + 1);

      return Tuple.make(items, next);
    });
  });

  return Stream.runCollect(pages);
};

/**
 * Every item of a paged listing at an address, each page read with `decode`;
 * the call's request keeps the parameters it has, the page's are set on it.
 */
export const listing = <Item>(connection: GitHubConnection, call: GitHubCall, decode: AnswerDecoder<readonly Item[]>) => {
  return allPages((page) => {
    const paged: GitHubCall = {
      ...call,
      request: call.request.pipe(
        HttpClientRequest.setUrlParams({
          page,
          per_page: PER_PAGE,
        }),
      ),
    };

    return sendRead(connection, paged, decode);
  });
};
