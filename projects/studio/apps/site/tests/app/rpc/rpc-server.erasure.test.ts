import { assert, describe, it } from '@effect/vitest';
import { Array, Effect } from 'effect';

import { decodeRef } from '#tests/helpers/addresses.ts';
import { studio } from '#tests/helpers/studio-fixture.ts';

describe('Erasing all data over HTTP', () => {
  it.effect('erases the signed-in user’s data and nobody else’s', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const generation = yield* fixture.completed;
      const address = yield* decodeRef(generation.ref);

      const bob = yield* fixture.rpc({
        user: 'bob',
      });

      const erased = yield* bob.EraseAllData();
      const alice = yield* fixture.rpc();
      const page = yield* alice.ListImages({});

      assert.deepStrictEqual(erased, {
        erased: true,
      });
      assert.deepStrictEqual(
        Array.map(page.generations, ({ requestId }) => {
          return requestId;
        }),
        [address.requestId],
      );
    });
  });

  it.effect('refuses while the user’s generation started moments ago, and keeps it', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();
      const generation = yield* fixture.completed;
      const address = yield* decodeRef(generation.ref);
      const alice = yield* fixture.rpc();

      const refusal = yield* alice.EraseAllData().pipe(Effect.flip);
      const info = yield* alice.ResultInfo(address);

      assert.strictEqual(refusal._tag, 'ValidationError');
      assert.strictEqual(info.mime, 'image/png');
    });
  });

  it.effect('refuses a request that is not signed in', () => {
    return Effect.gen(function* () {
      const fixture = yield* studio();

      const anonymous = yield* fixture.rpc({
        user: null,
      });

      const failure = yield* anonymous.EraseAllData().pipe(Effect.flip);

      assert.strictEqual(failure._tag, 'RpcClientError');
    });
  });
});
