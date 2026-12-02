import { assert, describe, it } from '@effect/vitest';
import { respondWith } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { recordedCalls } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Effect } from 'effect';

import { generatorWith, TEST_KEY, unavailableOnce } from '#tests/helpers/bfl-adapter.ts';
import { untrustedRedirect } from '#tests/helpers/bfl-api.ts';

describe('BFL key verification', () => {
  it.effect('rejects a credential-verification redirect', () => {
    return Effect.gen(function* () {
      const generator = yield* generatorWith(respondWith(untrustedRedirect));

      const failure = yield* Effect.flip(generator.verify(TEST_KEY));

      assert.match(failure.message, /unexpected redirect/u);
    });
  });

  it.effect('does not send a second request after a credential redirect', () => {
    const fetch = respondWith(untrustedRedirect);

    return Effect.gen(function* () {
      const generator = yield* generatorWith(fetch);

      yield* Effect.flip(generator.verify(TEST_KEY));

      assert.lengthOf(recordedCalls(fetch), 1);
    });
  });

  it.live('retries an unavailable key verification', () => {
    const fetch = unavailableOnce(
      Response.json({
        credits: 1,
      }),
    );

    return Effect.gen(function* () {
      const generator = yield* generatorWith(fetch);

      yield* generator.verify(TEST_KEY);

      assert.lengthOf(recordedCalls(fetch), 2);
    });
  });
});
