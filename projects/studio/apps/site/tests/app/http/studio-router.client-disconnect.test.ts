import { assert, describe, it } from '@effect/vitest';
import { answerAlways, answerNext } from '@microeinhundert/test-kit/shared/lib/scripted-operation.ts';
import { Deferred, Effect, Fiber, MutableRef, Redacted } from 'effect';
import { UrlParams } from 'effect/http';

import { generationPath } from '#tests/helpers/addresses.ts';
import { clientConnection, droppedDuringWrite, isConnected, stalled, studioWithStallableWrites } from '#tests/helpers/client-disconnect.ts';
import { newStall } from '#tests/helpers/stalled-writes.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import { TEST_KEY } from '#tests/helpers/studio-network.ts';

/**
 * The write of the key of a connection.
 */
const KEY_SAVE = /INSERT INTO credentials/u;

/**
 * The removal of the key of a connection.
 */
const KEY_REMOVAL = /DELETE FROM credentials/u;

describe('A client disconnect on a read route and the connection routes', () => {
  it.effect('cuts short a download route whose storage read has not answered, with the client-abort status', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const stall = yield* newStall;
      const client = clientConnection();
      answerAlways(fixture.bucket.gets, stalled(stall, MutableRef.get(fixture.bucket.gets.usualAnswer)));

      const pending = yield* Effect.forkChild(
        fixture.get(generationPath('download', ref), {
          signal: client.signal,
        }),
      );

      yield* Deferred.await(stall.entered);
      client.disconnect();

      const response = yield* Fiber.join(pending);
      yield* Deferred.succeed(stall.release, undefined);
      assert.strictEqual(response.status, 499);
    });
  });

  it.effect('answers 499 and saves no key when the connection form is aborted while the key is verified', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const stall = yield* newStall;
      const client = clientConnection();
      answerNext(fixture.fetch, stalled(stall, MutableRef.get(fixture.fetch.usualAnswer)));

      const pending = yield* Effect.forkChild(
        fixture.request('/actions/connection', {
          body: UrlParams.fromInput({
            key: TEST_KEY,
          }),
          signal: client.signal,
        }),
      );

      yield* Deferred.await(stall.entered);
      client.disconnect();
      const response = yield* Fiber.join(pending);
      yield* Deferred.succeed(stall.release, undefined);

      const isSaved = yield* isConnected(fixture);
      assert.deepStrictEqual([response.status, isSaved], [499, false]);
    });
  });

  it.effect('saves the key when the connection form is aborted after the key was verified, while it is being saved', () => {
    return Effect.gen(function* () {
      const { fixture, writes } = yield* studioWithStallableWrites(true);
      const client = clientConnection();
      const stall = yield* writes.stall(KEY_SAVE);

      yield* droppedDuringWrite(
        fixture.request('/actions/connection', {
          body: UrlParams.fromInput({
            key: TEST_KEY,
          }),
          signal: client.signal,
        }),
        stall,
        client,
      );

      const isSaved = yield* isConnected(fixture);
      assert.isTrue(isSaved);
    });
  });

  it.effect('saves the key when an RPC connect is aborted after the key was verified, while it is being saved', () => {
    return Effect.gen(function* () {
      const { fixture, writes } = yield* studioWithStallableWrites(true);
      const client = clientConnection();

      const rpc = yield* fixture.rpc({
        signal: client.signal,
      });

      const stall = yield* writes.stall(KEY_SAVE);

      yield* droppedDuringWrite(
        rpc.Connect({
          key: Redacted.make(TEST_KEY),
        }),
        stall,
        client,
      );

      const isSaved = yield* isConnected(fixture);
      assert.isTrue(isSaved);
    });
  });

  it.effect('removes the key when the disconnection form is aborted while the key is being removed', () => {
    return Effect.gen(function* () {
      const { fixture, writes } = yield* studioWithStallableWrites(true);
      yield* fixture.connect;
      const client = clientConnection();
      const stall = yield* writes.stall(KEY_REMOVAL);

      yield* droppedDuringWrite(
        fixture.request('/actions/disconnect', {
          signal: client.signal,
        }),
        stall,
        client,
      );

      const isSaved = yield* isConnected(fixture);
      assert.isFalse(isSaved);
    });
  });
});
