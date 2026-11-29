import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Function, MutableRef, Option } from 'effect';

import { generationPath } from '#tests/helpers/addresses.ts';
import { recordingExecutionContext } from '#tests/helpers/execution-context.ts';
import { MemoryBucket } from '#tests/helpers/memory-bucket.ts';
import { migratedDatabase, openingDatabase } from '#tests/helpers/memory-database.ts';
import { rpcClients } from '#tests/helpers/rpc-client.ts';
import { scopedApplication } from '#tests/helpers/scoped-application.ts';
import { studio, type Studio } from '#tests/helpers/studio-fixture.ts';

/**
 * Lists the signed-in user's generations over RPC on a Worker whose credential key is the given value.
 */
const listWithKey = Effect.fn('listWithKey')(function* (key: string) {
  const database = yield* migratedDatabase;
  const application = yield* scopedApplication(openingDatabase(database));
  const bucket = new MemoryBucket();

  const client = yield* rpcClients((request) => {
    return application.fetch(
      request,
      {
        BUCKET: bucket,
        CREDENTIAL_ENCRYPTION_KEY: key,
      },
      recordingExecutionContext(),
    );
  })();

  return yield* client.ListImages({});
}, Effect.scoped);

describe('Worker credential configuration', () => {
  it.effect('serves requests that need no credential on a malformed key', () => {
    return Effect.gen(function* () {
      const page = yield* listWithKey('abc');

      assert.deepStrictEqual(page.generations, []);
    });
  });
});

/**
 * Waits for the promise the Worker last handed to `waitUntil`, which settles once the request has ended.
 */
const requestEnded = Effect.fn('requestEnded')(function* (fixture: Studio) {
  const waitedFor = MutableRef.get(fixture.executionContext.kept);
  const kept = Option.getOrThrow(Array.last(waitedFor));

  yield* Effect.promise(Function.constant(kept));
});

describe('The end of a request', () => {
  it.effect('settles the promise kept with waitUntil for a page', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const response = yield* fixture.get('/');
      yield* Effect.promise(() => {
        return response.text();
      });

      yield* requestEnded(fixture);
      assert.strictEqual(response.status, 200);
    });
  });

  it.effect('settles the promise kept with waitUntil for a route miss', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const response = yield* fixture.get('/no-such-route');

      yield* requestEnded(fixture);
      assert.strictEqual(response.status, 404);
    });
  });

  it.effect('settles the promise kept with waitUntil once a streamed body has been read', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const response = yield* fixture.get(generationPath('download', ref));
      yield* Effect.promise(() => {
        return response.arrayBuffer();
      });

      yield* requestEnded(fixture);
      assert.strictEqual(response.status, 200);
    });
  });
});
