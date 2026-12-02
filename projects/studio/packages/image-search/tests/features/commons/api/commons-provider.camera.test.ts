import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect, String } from 'effect';

import type { Snapshot } from '#src/shared/model/snapshot.ts';
import { madeBy } from '#tests/helpers/commons-edits.ts';
import { firstDatedSnapshot } from '#tests/helpers/commons-search.ts';

layer(NodeServices.layer)('Commons provider cameras', (it) => {
  it.effect.each<{
    readonly kind: Snapshot['camera']['kind'];
    readonly make: string;
    readonly model: string;
  }>([
    {
      kind: 'camera',
      make: 'Canon',
      model: 'EOS R6',
    },
    {
      kind: 'camera',
      make: 'NIKON CORPORATION',
      model: 'NIKON Z 6',
    },
    {
      kind: 'phone',
      make: 'Apple',
      model: 'iPhone 15 Pro',
    },
    {
      kind: 'phone',
      make: 'SAMSUNG',
      model: 'SM-S918B',
    },
    {
      kind: 'camera',
      make: 'SAMSUNG',
      model: 'NX1',
    },
    {
      kind: 'phone',
      make: 'Google',
      model: 'Pixel 8',
    },
    {
      kind: 'phone',
      make: 'Sony',
      model: 'Xperia 1 V',
    },
    {
      kind: 'phone',
      make: 'Sony',
      model: 'F8331',
    },
    {
      kind: 'camera',
      make: 'SONY',
      model: 'ILCE-7M3',
    },
    {
      kind: 'phone',
      make: 'Fairphone',
      model: 'FP4',
    },
  ])('reads a $make $model as a $kind from the file’s own EXIF', ({ kind, make, model }) => {
    return Effect.gen(function* () {
      const edit = yield* madeBy(make, model);
      const snapshot = yield* firstDatedSnapshot(edit);

      assert.deepStrictEqual(snapshot.camera, {
        kind,
        make,
        model,
      });
    });
  });

  it.effect('reads no device kind without an EXIF make, keeping the model', () => {
    return Effect.gen(function* () {
      const snapshot = yield* firstDatedSnapshot(String.trim);

      assert.deepStrictEqual(snapshot.camera, {
        kind: 'unknown',
        model: 'Canon EOS R6',
      });
    });
  });

  it.effect('reads no device from a file with no EXIF at all', () => {
    return Effect.gen(function* () {
      const snapshot = yield* firstDatedSnapshot(String.replace('"name": "Model"', '"name": "Other"'));

      assert.deepStrictEqual(snapshot.camera, {
        kind: 'unknown',
      });
    });
  });
});
