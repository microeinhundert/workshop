import { assert, describe, it } from '@effect/vitest';
import { Effect, MutableRef, Option } from 'effect';

import { SIGN_IN_COOKIE, siteHandler } from '#src/features/seeding/api/site-handler.ts';

/**
 * The origin of the dev server the handler forwards to.
 */
const SITE_ORIGIN = 'http://localhost:5199';

/**
 * A `fetch` that records the request it receives and answers it with 204, and the request it received.
 */
const recordingFetch = () => {
  const received = MutableRef.make(Option.none<Request>());

  /**
   * The recording `fetch`.
   */
  const send = (input: RequestInfo | URL, init?: RequestInit) => {
    MutableRef.set(received, Option.some(new Request(input, init)));

    return Promise.resolve(
      new Response(null, {
        status: 204,
      }),
    );
  };

  return {
    received: () => {
      return received.pipe(MutableRef.get, Option.getOrThrow);
    },
    send,
  };
};

describe('Site handler', () => {
  it.effect('forwards a fixture request to the dev server, signed in and from its origin', () => {
    return Effect.gen(function* () {
      const { received, send } = recordingFetch();

      const response = yield* Effect.promise(() => {
        return siteHandler(
          SITE_ORIGIN,
          send,
        )(
          new Request('http://example.com/api/generations?page=2', {
            body: '{}',
            headers: {
              'content-type': 'application/json',
              origin: 'http://example.com',
            },
            method: 'POST',
          }),
        );
      });

      const request = received();

      assert.strictEqual(response.status, 204);
      assert.strictEqual(request.url, `${SITE_ORIGIN}/api/generations?page=2`);
      assert.strictEqual(request.method, 'POST');
      assert.strictEqual(request.headers.get('cookie'), SIGN_IN_COOKIE);
      assert.strictEqual(request.headers.get('origin'), SITE_ORIGIN);
      assert.strictEqual(request.headers.get('content-type'), 'application/json');
    });
  });

  it.effect('adds no origin to a request that states none', () => {
    return Effect.gen(function* () {
      const { received, send } = recordingFetch();

      yield* Effect.promise(() => {
        return siteHandler(SITE_ORIGIN, send)(new Request('http://example.com/library'));
      });

      assert.isNull(received().headers.get('origin'));
    });
  });

  it.effect('rejects a request it cannot address to the dev server', () => {
    return Effect.gen(function* () {
      const { send } = recordingFetch();

      const rejection = yield* Effect.flip(
        Effect.tryPromise({
          catch: String,
          try: () => {
            return siteHandler('not an origin', send)(new Request('http://example.com/library'));
          },
        }),
      );

      assert.include(rejection, 'Invalid URL: "/library" with base "not an origin"');
    });
  });
});
