import { assert, describe, it } from '@effect/vitest';
import { Effect, Ref } from 'effect';

import { assetSource } from '#src/shared/model/asset-image-source.ts';
import { assetOfBytes } from '#src/shared/model/stored-asset.ts';

describe('Asset image source', () => {
  it.effect('reads nothing from the asset until the source is read', () => {
    return Effect.gen(function* () {
      const reads = yield* Ref.make(0);

      const source = assetSource({
        ...assetOfBytes(Uint8Array.of(1, 2, 3, 4), 'image/png'),
        readBytes: Ref.update(reads, (count) => {
          return count + 1;
        }).pipe(Effect.as(Uint8Array.of(1, 2, 3, 4))),
      });

      const before = yield* Ref.get(reads);
      const range = yield* source.read(1, 2);
      const after = yield* Ref.get(reads);

      assert.deepStrictEqual([before, [...range], after, source.size], [0, [2, 3], 1, 4]);
    });
  });
});
