import { Option, pipe, String } from 'effect';
import { Headers } from 'effect/http';

/**
 * The value of a Fetch Metadata request header such as `Sec-Fetch-Site` or `Sec-Fetch-Mode`, trimmed and lowercased as
 * the tokens of those headers are compared; an empty or missing one counts as absent.
 */
export const fetchMetadata = (headers: Headers.Headers, name: string) => {
  return pipe(Headers.get(headers, name), Option.map(String.trim), Option.filter(String.isNonEmpty), Option.map(String.toLowerCase));
};
