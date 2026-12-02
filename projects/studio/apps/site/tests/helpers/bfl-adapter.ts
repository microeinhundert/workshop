import { type FetchStub, scriptedFetch } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { stubClient } from '@microeinhundert/test-kit/features/http/lib/http-client-stub.ts';
import { answerNext } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Effect, Redacted } from 'effect';

import { BflImageGenerator } from '#src/features/generations/api/bfl-generator.ts';

/**
 * BFL key the generator authenticates with, redacted as the credential vault returns it.
 */
export const TEST_KEY = Redacted.make('test-key');

/**
 * Provider answer to a request BFL could not serve right now.
 */
const unavailable = () => {
  return new Response(null, {
    status: 503,
  });
};

/**
 * Fetch stub that answers the first request as unavailable and the next one with the given response.
 */
export const unavailableOnce = (response: Response) => {
  const fetch = scriptedFetch(() => {
    return Promise.resolve(response);
  });

  answerNext(fetch, () => {
    return Promise.resolve(unavailable());
  });

  return fetch;
};

/**
 * The adapter under test, sending every request through the given fetch stub.
 */
export const generatorWith = Effect.fnUntraced(function* (fetch: FetchStub) {
  const client = yield* stubClient(fetch.run);

  return new BflImageGenerator(client);
});
