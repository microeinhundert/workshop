import { respondWith } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { Array, Effect, pipe, type Schema, String } from 'effect';

import { REPOSITORY_URL, sentRequests } from '#tests/helpers/scripted-github.ts';

/**
 * A scripted `fetch`, whose requests a test reads back.
 */
type ScriptedFetch = Parameters<typeof sentRequests>[0];

/**
 * The body a request was sent with, read as JSON.
 */
export const sentJson = (request: Request) => {
  return Effect.promise((): Promise<Schema.Json> => {
    return request.json();
  });
};

/**
 * A GitHub that answers every request with no content.
 */
export const noContent = () => {
  return respondWith(() => {
    return new Response(null, {
      status: 204,
    });
  });
};

/**
 * The address of the `widgets/prod` environment, its slash encoded.
 */
export const PROD_URL = `${REPOSITORY_URL}/environments/widgets%2Fprod`;

/**
 * The method and address of each request a scripted `fetch` was sent, the query left out.
 */
export const sentAddresses = (fetch: ScriptedFetch) => {
  return Array.map(sentRequests(fetch), (request) => {
    return `${request.method} ${pipe(request.url, String.split('?'), Array.headNonEmpty)}`;
  });
};
