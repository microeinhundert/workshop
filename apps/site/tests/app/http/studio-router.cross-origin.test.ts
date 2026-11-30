import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';
import { UrlParams } from 'effect/http';

import { ORIGIN } from '#tests/helpers/addresses.ts';
import { errorAnswer } from '#tests/helpers/response-bodies.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import { TEST_KEY } from '#tests/helpers/studio-network.ts';

/**
 * How a submitted form claims where it comes from: its fetch metadata, method and origin.
 */
interface Submission {
  readonly headers?: {
    readonly [key: string]: string;
  };
  readonly method?: string;
  readonly requestOrigin?: null | string;
}

/**
 * Submits the connection form with the given cross-origin headers and answers its status.
 */
const submitStatus = Effect.fn('submitStatus')(function* (options: Submission) {
  const fixture = yield* studio();

  const response = yield* fixture.request('/actions/connection', {
    body: UrlParams.fromInput({
      key: TEST_KEY,
    }),
    ...options,
  });

  return response.status;
});

describe('Cross-origin protection', () => {
  it.effect.each([
    {
      expected: 403,
      name: 'another origin',
      options: {
        requestOrigin: 'https://untrusted.example',
      },
    },
    {
      expected: 403,
      name: 'an origin that is not a URL',
      options: {
        requestOrigin: 'not a url',
      },
    },
    {
      expected: 403,
      name: 'an origin with credentials',
      options: {
        requestOrigin: 'https://user:secret@test.example',
      },
    },
    {
      expected: 303,
      name: 'the Studio origin',
      options: {
        requestOrigin: ORIGIN,
      },
    },
    {
      expected: 303,
      name: 'no origin, as a client that is not a browser sends',
      options: {
        requestOrigin: null,
      },
    },
    {
      expected: 403,
      name: 'a cross-site fetch',
      options: {
        headers: {
          'sec-fetch-site': 'cross-site',
        },
      },
    },
    {
      expected: 403,
      name: 'a same-site fetch from another origin',
      options: {
        headers: {
          'sec-fetch-site': 'same-site',
        },
      },
    },
    {
      expected: 303,
      name: 'a same-origin fetch, whatever its origin header says',
      options: {
        headers: {
          'sec-fetch-site': ' Same-Origin ',
        },
        requestOrigin: 'https://untrusted.example',
      },
    },
    {
      expected: 303,
      name: 'a navigation the user started',
      options: {
        headers: {
          'sec-fetch-site': 'none',
        },
        requestOrigin: 'https://untrusted.example',
      },
    },
  ])('answers a form posted from $name with $expected', ({ expected, options }) => {
    return Effect.gen(function* () {
      const status = yield* submitStatus(options);

      assert.strictEqual(status, expected);
    });
  });

  it.effect('lets a cross-origin page read with a safe method', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.get('/library', {
        headers: {
          'sec-fetch-site': 'cross-site',
        },
        requestOrigin: 'https://untrusted.example',
      });

      assert.strictEqual(response.status, 200);
    });
  });

  it.effect('refuses a cross-origin write with the forbidden JSON failure, even on a path nothing serves', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const response = yield* fixture.request('/unknown/path', {
        requestOrigin: 'https://untrusted.example',
      });

      const answer = yield* errorAnswer(response);
      assert.deepStrictEqual(answer, {
        body: {
          error: 'Forbidden',
        },
        status: 403,
      });
    });
  });
});
