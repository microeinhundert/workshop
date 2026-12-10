// @vitest-environment happy-dom

import { assert, describe, it } from '@effect/vitest';
import { Effect } from 'effect';

import { HYDRATED_ATTRIBUTE, markHydrated } from '#src/app/ui/hydration-mark.ts';

describe('hydration mark', () => {
  it.effect('marks the root it is given once it runs, and not before', () => {
    return Effect.gen(function* () {
      const root = document.createElement('html');
      const marking = markHydrated(root);

      assert.isFalse(root.hasAttribute(HYDRATED_ATTRIBUTE));

      yield* marking;

      assert.strictEqual(root.getAttribute(HYDRATED_ATTRIBUTE), 'true');
    });
  });
});
