import { assert, describe, it } from '@effect/vitest';
import { respondWith } from '@microeinhundert/test-kit';
import { Effect } from 'effect';

import { POLL_REQUEST_TIMEOUT } from '#src/features/generations/model/polling-policy.ts';
import { BflPollingUrlSchema } from '#src/features/generations/model/provider-outcome.ts';
import { generatorWith, TEST_KEY } from '#tests/helpers/bfl-adapter.ts';
import { BFL_POLL_URL } from '#tests/helpers/bfl-api.ts';
import { CAPTION } from '#tests/helpers/draft-inputs.ts';

/**
 * A BFL answer with an HTTP status and no body.
 */
const answeringWith = (status: number) => {
  return respondWith(() => {
    return new Response(null, {
      status,
    });
  });
};

describe('BFL refusals', () => {
  it.effect.each([
    {
      expected: 'BFL refused the request (HTTP 400): the request is malformed; check the draft and submit again.',
      status: 400,
    },
    {
      expected: 'BFL refused the request (HTTP 401): BFL did not accept the key; connect a valid key.',
      status: 401,
    },
    {
      expected: 'BFL refused the request (HTTP 402): the BFL account has too few credits; add credits at BFL.',
      status: 402,
    },
    {
      expected: 'BFL refused the request (HTTP 403): the key has no permission for FLUX 3.1 Image; connect a key with access.',
      status: 403,
    },
    {
      expected: 'BFL refused the request (HTTP 422): the request has invalid parameters; check the draft and submit again.',
      status: 422,
    },
    {
      expected: 'BFL refused the request (HTTP 429): the account’s rate limit is reached; try again in a moment.',
      status: 429,
    },
  ])('rejects a submission BFL answered with HTTP $status, naming the cause', ({ expected, status }) => {
    return Effect.gen(function* () {
      const generator = yield* generatorWith(answeringWith(status));

      const outcome = yield* generator.submit(
        {
          boundingBoxes: [],
          images: {},
          prompt: CAPTION,
          resolution: '2k',
        },
        TEST_KEY,
      );

      assert.deepStrictEqual(outcome, {
        message: expected,
        status: 'Rejected',
      });
    });
  });

  it.effect.each([{ status: 408 }, { status: 418 }, { status: 500 }, { status: 502 }, { status: 503 }, { status: 504 }])('leaves the outcome of a submission BFL answered with HTTP $status uncertain', ({ status }) => {
    return Effect.gen(function* () {
      const generator = yield* generatorWith(answeringWith(status));

      const failure = yield* Effect.flip(
        generator.submit(
          {
            boundingBoxes: [],
            images: {},
            prompt: CAPTION,
            resolution: '2k',
          },
          TEST_KEY,
        ),
      );

      assert.strictEqual(failure.reason._tag, 'BflRequestFailed');
      assert.strictEqual(failure.message, `BFL answered HTTP ${status}; the submission outcome is uncertain. Resume the same request.`);
    });
  });

  it.effect.each([{ status: 401 }, { status: 403 }])('rejects the key when key verification is answered with HTTP $status', ({ status }) => {
    return Effect.gen(function* () {
      const generator = yield* generatorWith(answeringWith(status));

      const failure = yield* Effect.flip(generator.verify(TEST_KEY));

      assert.strictEqual(failure.reason._tag, 'BflKeyRejected');
    });
  });

  it.live.each([
    {
      expected: 'BFL refused the request (HTTP 402): the BFL account has too few credits; add credits at BFL.',
      status: 402,
    },
    {
      expected: 'BFL refused the request (HTTP 429): the account’s rate limit is reached; try again in a moment.',
      status: 429,
    },
    {
      expected: 'BFL refused the request (HTTP 500): BFL failed internally; try again later.',
      status: 500,
    },
    {
      expected: 'BFL refused the request (HTTP 503): BFL is temporarily unavailable; try again in a moment.',
      status: 503,
    },
    {
      expected: 'BFL refused the request (HTTP 408): BFL timed out waiting for the request; try again in a moment.',
      status: 408,
    },
    {
      expected: 'BFL refused the request (HTTP 502): BFL’s gateway got no valid answer; try again in a moment.',
      status: 502,
    },
    {
      expected: 'BFL refused the request (HTTP 504): BFL’s gateway timed out; try again in a moment.',
      status: 504,
    },
  ])('reports BFL’s refusal, not a rejected key, when key verification is answered with HTTP $status', ({ expected, status }) => {
    return Effect.gen(function* () {
      const generator = yield* generatorWith(answeringWith(status));

      const failure = yield* Effect.flip(generator.verify(TEST_KEY));

      assert.strictEqual(failure.reason._tag, 'BflRequestFailed');
      assert.strictEqual(failure.message, expected);
    });
  });

  it.effect.each([{ status: 401 }, { status: 403 }])('rejects the key when a status poll is answered with HTTP $status', ({ status }) => {
    return Effect.gen(function* () {
      const generator = yield* generatorWith(answeringWith(status));

      const failure = yield* Effect.flip(generator.poll(BflPollingUrlSchema.make(BFL_POLL_URL), TEST_KEY, POLL_REQUEST_TIMEOUT));

      assert.strictEqual(failure.reason._tag, 'BflKeyRejected');
    });
  });

  it.effect.each([{ status: 429 }, { status: 500 }, { status: 503 }])('asks to resume a status poll answered with HTTP $status', ({ status }) => {
    return Effect.gen(function* () {
      const generator = yield* generatorWith(answeringWith(status));

      const failure = yield* Effect.flip(generator.poll(BflPollingUrlSchema.make(BFL_POLL_URL), TEST_KEY, POLL_REQUEST_TIMEOUT));

      assert.strictEqual(failure.reason._tag, 'BflRequestFailed');
      assert.strictEqual(failure.message, `Polling failed (HTTP ${status}); resume the same job later`);
    });
  });
});
