import { assert, describe, it } from '@effect/vitest';
import { firstRequest, respondWith } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { recordedCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Array, Duration, Effect } from 'effect';

import { generatorWith, unavailableOnce } from '#tests/helpers/bfl-adapter.ts';
import { imageResponse } from '#tests/helpers/bfl-api.ts';

/**
 * Delivery URL the download tests fetch.
 */
const RESULT_URL = 'https://delivery.bfl.ai/result.png';

/**
 * One-byte image as the delivery host serves it.
 */
const tinyImage = () => {
  return imageResponse(new Uint8Array([1]));
};

/**
 * Downloads a result image through a fetch stub and returns the request options it received.
 */
const downloadOptions = Effect.gen(function* () {
  const fetch = respondWith(tinyImage);
  const generator = yield* generatorWith(fetch);
  yield* generator.download(RESULT_URL, Duration.zero);

  return firstRequest(fetch).init ?? {};
});

describe('BFL download requests', () => {
  it.effect('does not send the BFL key to the image download host', () => {
    return Effect.gen(function* () {
      const { headers } = yield* downloadOptions;

      assert.deepStrictEqual(Array.fromIterable(new Headers(headers).keys()), []);
    });
  });

  it.effect('uses manual redirects for image downloads', () => {
    return Effect.gen(function* () {
      const { redirect } = yield* downloadOptions;

      assert.strictEqual(redirect, 'manual');
    });
  });

  it.live('retries an unavailable result download', () => {
    const fetch = unavailableOnce(tinyImage());

    return Effect.gen(function* () {
      const generator = yield* generatorWith(fetch);

      yield* generator.download(RESULT_URL, Duration.zero);

      assert.lengthOf(recordedCalls(fetch), 2);
    });
  });
});
