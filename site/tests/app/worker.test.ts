import { describe, it } from '@effect/vitest';
import { deepStrictEqual } from '@effect/vitest/utils';
import { Effect } from 'effect';

import { MemoryBucket } from '#scripts/lib/memory-bucket.ts';
import { rpcClients } from '#tests/helpers/rpc-client.ts';
import { createApplication } from '@/app/worker';

/**
 * Lists the signed-in user's generations over RPC on a Worker whose credential key is the given value.
 */
const listWithKey = Effect.fn('listWithKey')(function* (key: string) {
  const application = createApplication();
  const bucket = new MemoryBucket();

  const client = yield* rpcClients((request) => {
    return application(request, { BUCKET: bucket, CREDENTIAL_ENCRYPTION_KEY: key });
  })();

  return yield* client.ListGenerations({});
}, Effect.scoped);

describe('Worker credential configuration', () => {
  it.effect('serves requests that need no credential on a malformed key', () => {
    return Effect.gen(function* () {
      const page = yield* listWithKey('abc');
      deepStrictEqual(page.generations, []);
    });
  });
});
