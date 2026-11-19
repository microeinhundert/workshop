import { Array, Effect, Option, Schema, String } from 'effect';
import type { MockInstance } from 'vite-plus/test';

import { BflSubmissionBodySchema } from '@/features/generations/api/bfl-generator';

import { BFL_SUBMIT_URL, bodyText } from './provider.ts';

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
 * Decodes the JSON body of a paid BFL submission through the provider adapter's wire schema.
 */
const decodeSubmission = Schema.decodeUnknownEffect(Schema.fromJsonString(BflSubmissionBodySchema));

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
 * Decodes the bodies of every paid BFL submission so far, oldest first.
 */
export const createSubmissions = (requests: RequestsMatching) => {
  return Effect.suspend(() => {
    return Effect.forEach(
      requests(BFL_SUBMIT_URL),
      (captured) => {
        return decodeSubmission(bodyText(captured.init?.body));
      },
      { concurrency: 1 },
    );
  });
};

/**
 * The first outbound call a fetch spy captured; a test whose code under test sent nothing fails loudly.
 */
export const firstRequest = (fetch: MockInstance<typeof globalThis.fetch>) => {
  return Option.getOrThrow(Array.head(createRequests(fetch)('')));
};
