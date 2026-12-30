import { assert, describe, it } from '@effect/vitest';
import { Array, Effect, Ref } from 'effect';

import { fixAndFormat } from '#src/features/lint-runs/lib/fix-passes.ts';

describe('fixAndFormat', () => {
  it.effect('formats after the fix passes and fixes again, so a fix that formatting made possible is applied', () => {
    return Effect.gen(function* () {
      const calls = yield* Ref.make(Array.empty<string>());

      yield* fixAndFormat(Ref.update(calls, Array.append('fix')), Ref.update(calls, Array.append('format')));

      const recorded = yield* Ref.get(calls);

      assert.deepStrictEqual(recorded, ['fix', 'format', 'fix', 'format']);
    });
  });
});
