import { assert, describe, it } from '@effect/vitest';
import { Array, Duration, Effect, Function, MutableRef, Option } from 'effect';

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
 * Whether the promise the Worker last handed to `waitUntil` settles within the window.
 */
const settlesWithin = Effect.fn('settlesWithin')(function* (fixture: Studio, window: Duration.Duration) {
  const waitedFor = MutableRef.get(fixture.executionContext.kept);
  const kept = Option.getOrThrow(Array.last(waitedFor));

  return yield* Effect.promise(Function.constant(kept)).pipe(Effect.as(true), Effect.timeoutOption(window), Effect.map(Option.getOrElse(Function.constFalse)));
});

describe('The end of a request', () => {
  it.live('settles the promise kept with waitUntil for a page', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const response = yield* fixture.get('/');
      yield* Effect.promise(() => {
        return response.text();
      });

      const isSettled = yield* settlesWithin(fixture, Duration.seconds(2));
      assert.deepStrictEqual([response.status, isSettled], [200, true]);
    });
  });

  it.live('settles the promise kept with waitUntil for a route miss', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const response = yield* fixture.get('/no-such-route');

      const isSettled = yield* settlesWithin(fixture, Duration.seconds(2));
      assert.deepStrictEqual([response.status, isSettled], [404, true]);
    });
  });

  it.live('settles the promise kept with waitUntil for a streamed body once it has been read', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const response = yield* fixture.get(generationPath('download', ref));

      yield* Effect.promise(() => {
        return response.arrayBuffer();
      });

      const isSettled = yield* settlesWithin(fixture, Duration.seconds(2));
      assert.deepStrictEqual([response.status, isSettled], [200, true]);
    });
  });
});
