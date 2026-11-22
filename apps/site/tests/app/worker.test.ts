import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { MemoryBucket } from '#tests/helpers/memory-bucket.ts';
import { migratedDatabase, openingDatabase } from '#tests/helpers/memory-database.ts';
import { rpcClients } from '#tests/helpers/rpc-client.ts';
import { scopedApplication } from '#tests/helpers/scoped-application.ts';

/**
 * Lists the signed-in user's generations over RPC on a Worker whose credential key is the given value.
 */
const listWithKey = Effect.fn('listWithKey')(function* (key: string) {
  const database = yield* migratedDatabase;
  const application = yield* scopedApplication(openingDatabase(database));
  const bucket = new MemoryBucket();

  const client = yield* rpcClients((request) => {
    return application.fetch(request, {
      BUCKET: bucket,
      CREDENTIAL_ENCRYPTION_KEY: key,
    });
  })();

  return yield* client.ListGenerations({});
}, Effect.scoped);

describe('Worker credential configuration', () => {
  it.effect('serves requests that need no credential on a malformed key', () => {
    return Effect.gen(function* () {
      const page = yield* listWithKey('abc');

      assert.deepStrictEqual(page.generations, []);
    });
  });
});
