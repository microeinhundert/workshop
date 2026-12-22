import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { requireCountDifferences, requireEnumDifferences, requireRangeDifferences } from '#tests/helpers/stage-drift.ts';
import { stageSources } from '#tests/helpers/stage-sources.ts';

layer(NodeServices.layer)('The client against the ranges of the stage’s guard', (it) => {
  it.effect('writes every field the guard declares with its very range, any number or none, bounds no other, and bounds a colour’s channels as the guard does', () => {
    return Effect.gen(function* () {
      const { sources } = yield* stageSources;
      const { count, differences } = yield* Effect.fromResult(requireRangeDifferences(sources));

      // Declare()'s 36 declarations, three effects' 9 fields, five colours' 20 channels, a head's 28 channels and two
      // trusses' 6 fields: a reading of the C++ that misses some reads fewer.
      assert.strictEqual(count, 99);
      assert.deepStrictEqual(differences, []);
    });
  });

  it.effect('names every group, bank, pattern, prism and shutter mode as the stage’s enums do', () => {
    return Effect.gen(function* () {
      const { headers } = yield* stageSources;
      const differences = yield* Effect.fromResult(requireEnumDifferences(headers));

      assert.deepStrictEqual(differences, []);
    });
  });

  it.effect('counts the heads of each group, the Fixtures, the projectors and the gap columns as the stage does', () => {
    return Effect.gen(function* () {
      const { sources } = yield* stageSources;
      const differences = yield* Effect.fromResult(requireCountDifferences(sources));

      assert.deepStrictEqual(differences, []);
    });
  });
});
