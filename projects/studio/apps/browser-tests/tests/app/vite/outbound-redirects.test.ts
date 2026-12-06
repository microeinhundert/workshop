import { assert, describe, it } from '@effect/vitest';
import { Effect, MutableRef, Option } from 'effect';

import { redirectedFetch } from '#src/app/vite/outbound-redirects.ts';

/**
 * Where the stand-in of these cases answers.
 */
const REDIRECTS = {
  redirects: [
    {
      hostSuffix: 'bfl.ai',
      pathPrefix: '',
    },
    {
      hostSuffix: 'oaiusercontent.com',
      pathPrefix: '/chat-files',
    },
  ],
  standInOrigin: 'http://127.0.0.1:8799',
};

/**
 * A redirecting `fetch` over an upstream that records the request it receives and answers it with 204.
 */
const recordingFetch = () => {
  const received = MutableRef.make(Option.none<Request>());

  const fetch = redirectedFetch((input, init) => {
    MutableRef.set(received, Option.some(new Request(input, init)));

    return Promise.resolve(
      new Response(null, {
        status: 204,
      }),
    );
  }, REDIRECTS);

  return {
    fetch,
    received,
  };
};

/**
 * The request the upstream received, failing when none arrived.
 */
const receivedRequest = (received: MutableRef.MutableRef<Option.Option<Request>>) => {
  return received.pipe(MutableRef.get, Effect.fromOption);
};

describe('Outbound redirects', () => {
  it.effect('sends a BFL request to the stand-in with its path and query', () => {
    return Effect.gen(function* () {
      const { fetch, received } = recordingFetch();

      yield* Effect.promise(() => {
        return fetch('https://api.bfl.ai/v1/get_result?id=job-1');
      });

      const request = yield* receivedRequest(received);
      assert.strictEqual(request.url, 'http://127.0.0.1:8799/v1/get_result?id=job-1');
    });
  });

  it.effect('keeps the method, headers and body of a redirected request', () => {
    return Effect.gen(function* () {
      const { fetch, received } = recordingFetch();

      yield* Effect.promise(() => {
        return fetch('https://api.bfl.ai/v1/flux-3.1-image', {
          body: 'prompt',
          headers: {
            'x-key': 'secret',
          },
          method: 'POST',
        });
      });

      const request = yield* receivedRequest(received);

      const body = yield* Effect.promise(() => {
        return request.text();
      });

      assert.deepStrictEqual(
        {
          body,
          key: request.headers.get('x-key'),
          method: request.method,
        },
        {
          body: 'prompt',
          key: 'secret',
          method: 'POST',
        },
      );
    });
  });

  it.effect('sends a subdomain of a redirected host below its path prefix', () => {
    return Effect.gen(function* () {
      const { fetch, received } = recordingFetch();

      yield* Effect.promise(() => {
        return fetch('https://files.oaiusercontent.com/person.png?signature=test');
      });

      const request = yield* receivedRequest(received);
      assert.strictEqual(request.url, 'http://127.0.0.1:8799/chat-files/person.png?signature=test');
    });
  });

  it.effect('refuses a request to any other host without calling upstream', () => {
    return Effect.gen(function* () {
      const { fetch, received } = recordingFetch();

      const failure = yield* Effect.flip(
        Effect.tryPromise({
          catch: String,
          try: () => {
            return fetch('https://notbfl.ai.example/v1/credits');
          },
        }),
      );

      assert.include(failure, 'blocked an outbound request to notbfl.ai.example');
      assert.isTrue(received.pipe(MutableRef.get, Option.isNone));
    });
  });
});
