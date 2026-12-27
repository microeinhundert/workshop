import { NodeServices } from '@effect/platform-node';
import { assert, layer } from '@effect/vitest';
import { Effect } from 'effect';

import { requireCountDifferences, requireEnumDifferences, requireRangeDifferences, requireWholeDifferences } from '#tests/helpers/stage-drift.ts';
import { stageSources } from '#tests/helpers/stage-sources.ts';

// These read the guard's C++ rather than data the engine writes out (#2488): CI runs them on every pull request without
// the engine, so a range changed on one side alone fails there, not only in `unreal:test` on a Mac; a header they
// cannot read fails as `CppUnreadable` (`command-ranges.unreadable.test.ts`) rather than passing; and generated data
// would be a committed build product outside `Content/` (ADR 0034). A change to the headers' form changes the parse.
layer(NodeServices.layer)('The client against the ranges of the stage’s guard', (it) => {
  it.effect('writes every field the guard declares with its very range, any number or none, bounds no other, and bounds a colour’s channels as the guard does', () => {
    return Effect.gen(function* () {
      const { sources } = yield* stageSources;
      const { count, differences } = yield* Effect.fromResult(requireRangeDifferences(sources));

      // A head's 314 fields and a laser's 105 (the values, phaser and swing of 35 channels of numbers are 11 each, of
      // two of whole numbers 5 and of two colours 12), two selections' 10 and the 109 others; the screens' 1591: 333 of
      // a layer's parameters at each of three places (28 channels of numbers, 6 of whole numbers and 6 plain fields),
      // 184 of its mask's (16 channels of numbers, one of whole numbers and 3 plain fields), their palettes' 12, their
      // drawings' elements' colours' 12, 8 names, an SVG, a selection's 5, the spread and the crossing's beats. A
      // reading of the C++ that misses some reads fewer.
      assert.strictEqual(count, 2162);
      assert.deepStrictEqual(differences, []);
    });
  });

  it.effect('names every group, bank, pattern, prism, mode, source, View and channel of the Desk, and every word of the screens, as the stage’s enums do', () => {
    return Effect.gen(function* () {
      const { headers } = yield* stageSources;
      const differences = yield* Effect.fromResult(requireEnumDifferences(headers));

      assert.deepStrictEqual(differences, []);
    });
  });

  it.effect('takes whole numbers alone where the stage’s field is an integer, and fractions where it is not, in every number it writes', () => {
    return Effect.gen(function* () {
      const { sources } = yield* stageSources;
      const { count, differences } = yield* Effect.fromResult(requireWholeDifferences(sources));

      // A walk of the client's schemas that misses some reads fewer.
      assert.strictEqual(count, 2123);
      assert.deepStrictEqual(differences, []);
    });
  });

  it.effect('counts the heads of each group, the Fixtures, the projectors, the gap columns, the LED panels and the most entries of the screens’ lists as the stage does, and is built for its API’s version', () => {
    return Effect.gen(function* () {
      const { sources } = yield* stageSources;
      const differences = yield* Effect.fromResult(requireCountDifferences(sources));

      assert.deepStrictEqual(differences, []);
    });
  });
});
