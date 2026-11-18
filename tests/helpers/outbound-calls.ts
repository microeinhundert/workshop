import { Array, String } from 'effect';
import type { MockInstance } from 'vite-plus/test';

import { BFL_SUBMIT_URL, bodyText } from './provider.ts';
import { decodeJson } from './wire.ts';

/**
 * One outbound network call captured by the fetch stub.
 */
export interface CapturedRequest {
  readonly init: RequestInit | undefined;
  readonly url: string;
}

/**
 * Outbound calls whose URL contains a fragment.
 */
type RequestsMatching = (fragment: string) => readonly CapturedRequest[];

/**
 * Lists the outbound calls a fetch spy captured whose URL contains a fragment.
 */
export const createRequests = (fetch: MockInstance<typeof globalThis.fetch>): RequestsMatching => {
  return (fragment) => {
    const captured = Array.map(fetch.mock.calls, ([input, init]): CapturedRequest => {
      return { init, url: new Request(input).url };
    });

    return Array.filter(captured, (call) => {
      return String.includes(fragment)(call.url);
    });
  };
};

/**
 * Lists the parsed bodies of every paid BFL submission, oldest first.
 */
export const createSubmissions = (requests: RequestsMatching) => {
  return (): readonly any[] => {
    return Array.map(requests(BFL_SUBMIT_URL), (captured) => {
      return decodeJson(bodyText(captured.init?.body));
    });
  };
};
