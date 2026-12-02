import { assert, describe, it } from '@effect/vitest';
import { respondWith } from '@microeinhundert/test-kit/features/http/lib/fetch-stub.ts';
import { answerAlways } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Effect, Redacted } from 'effect';

import { untrustedRedirect } from '#tests/helpers/bfl-api.ts';
import { isStored, storedText } from '#tests/helpers/bucket.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import { TEST_KEY } from '#tests/helpers/studio-network.ts';

/**
 * Storage key of the signed-in user's encrypted BFL key.
 */
const CREDENTIAL_KEY = 'users/alice/credential';

describe('BFL credentials', () => {
  it.effect('stores the key encrypted', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      yield* fixture.connect;

      assert.notInclude(storedText(fixture.bucket, CREDENTIAL_KEY), TEST_KEY);
    });
  });

  it.effect('reports a successfully saved connection', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* fixture.connect;

      const status = yield* fixture.tool('compose_status');

      assert.isTrue(status.connected);
    });
  });

  it.effect('keeps connection status scoped to the signed-in user', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      yield* fixture.connect;

      const status = yield* fixture.tool('compose_status', {}, 'bob');

      assert.isFalse(status.connected);
    });
  });

  it.effect('does not persist credentials after a provider redirect', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      answerAlways(fixture.fetch, respondWith(untrustedRedirect).run);
      const client = yield* fixture.rpc();

      yield* Effect.exit(
        client.Connect({
          key: Redacted.make(TEST_KEY),
        }),
      );

      assert.isFalse(isStored(fixture.bucket, CREDENTIAL_KEY));
    });
  });
});
