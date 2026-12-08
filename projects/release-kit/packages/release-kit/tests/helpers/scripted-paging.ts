import { Array, Function, Number, Option, pipe } from 'effect';

import { jsonResponse } from '#tests/helpers/json-response.ts';

/**
 * GitHub's answer to a read of something the repository does not hold.
 */
export const notFound = () => {
  return jsonResponse(404, {
    message: 'Not Found',
  });
};

/**
 * A number a request's query names, or the fallback where it names none.
 */
export const queryNumber = (url: URL, name: string, fallback: number) => {
  return pipe(Option.fromNullishOr(url.searchParams.get(name)), Option.flatMap(Number.parse), Option.getOrElse(Function.constant(fallback)));
};

/**
 * One page of a listing, by the `page` and `per_page` of the request.
 */
export const pageOf = <Item>(url: URL, items: readonly Item[]) => {
  const page = queryNumber(url, 'page', 1);
  const perPage = queryNumber(url, 'per_page', 30);

  return pipe(items, Array.drop((page - 1) * perPage), Array.take(perPage));
};
