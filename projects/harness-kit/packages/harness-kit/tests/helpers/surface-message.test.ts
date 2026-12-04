import { assert, describe, it } from '@effect/vitest';

import { uncoveredSurfaceMessage } from '#tests/helpers/surface-message.ts';

describe('uncoveredSurfaceMessage', () => {
  it('names the root configuration, its list and the line to add for each module the list misses', () => {
    assert.strictEqual(
      uncoveredSurfaceMessage(['projects/harness-kit/packages/harness-kit/src/features/x/lib/x-constructor.ts']),
      "the docs reference is generated from modules that `HARNESS_KIT_PUBLIC_SURFACE` in the root `harness.config.ts` does not list, so the stop reminder would miss a change to them: a person adds, to that list (a guarded file an agent cannot write, so ask for it), the line `'src/features/x/lib/x-constructor.ts',` for each: projects/harness-kit/packages/harness-kit/src/features/x/lib/x-constructor.ts",
    );
  });
});
