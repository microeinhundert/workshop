import { assert, describe, it } from '@effect/vitest';
import { answerAlways, answerNext } from '@studio/test-kit/shared/lib/scripted-operation.ts';
import { Deferred, Effect, Fiber, MutableRef } from 'effect';
import { UrlParams } from 'effect/http';

import { generationPath } from '#tests/helpers/addresses.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';
import { TEST_KEY } from '#tests/helpers/studio-network.ts';

/**
 * A client that can drop its request: the signal the request carries and the disconnect.
 */
const clientConnection = () => {
  const controller = new AbortController();

  return {
    disconnect: () => {
      controller.abort();
    },
    signal: controller.signal,
  };
};

/**
 * Answers a call as the given operation does, but only once the test releases it; the test learns when the call arrived.
 */
const stalled = <Call extends readonly unknown[], Answer>(entered: Deferred.Deferred<void>, release: Deferred.Deferred<void>, answer: (...call: Call) => Promise<Answer>) => {
  return (...call: Call) => {
    Deferred.doneUnsafe(entered, Effect.void);

    return release.pipe(Deferred.await, Effect.runPromise).then(() => {
      return answer(...call);
    });
  };
};

describe('A client disconnect', () => {
  it.effect('interrupts a read route whose storage has not answered', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const { ref } = yield* fixture.completed;
      const entered = yield* Deferred.make<void>();
      const release = yield* Deferred.make<void>();
      const client = clientConnection();
      answerAlways(fixture.bucket.gets, stalled(entered, release, MutableRef.get(fixture.bucket.gets.usualAnswer)));

      const pending = yield* Effect.forkChild(
        fixture.get(generationPath('download', ref), {
          signal: client.signal,
        }),
      );

      yield* Deferred.await(entered);
      client.disconnect();

      const response = yield* Fiber.join(pending);
      yield* Deferred.succeed(release, undefined);
      assert.strictEqual(response.status, 499);
    });
  });

  it.effect('leaves no connection half saved when the request is aborted while the key is verified', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const entered = yield* Deferred.make<void>();
      const release = yield* Deferred.make<void>();
      const client = clientConnection();
      answerNext(fixture.fetch, stalled(entered, release, MutableRef.get(fixture.fetch.usualAnswer)));

      const pending = yield* Effect.forkChild(
        fixture.request('/actions/connection', {
          body: UrlParams.fromInput({
            key: TEST_KEY,
          }),
          signal: client.signal,
        }),
      );

      yield* Deferred.await(entered);
      client.disconnect();
      yield* Deferred.succeed(release, undefined);
      yield* Fiber.join(pending);

      const rpc = yield* fixture.rpc();
      const status = yield* rpc.ConnectionStatus();
      assert.isTrue(status.connected);
    });
  });
});
