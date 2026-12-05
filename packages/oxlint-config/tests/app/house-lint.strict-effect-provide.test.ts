import { assert, describe, it } from '@effect/vitest';

import { HOUSE_LINT } from '#src/app/house-lint.ts';

describe('the strict-effect-provide entry of the preset', () => {
  it('is an error, since the playbook cites it as the rule that keeps a piped Effect.provide(layer) at an entry point', () => {
    assert.strictEqual(HOUSE_LINT.rules?.['effecttsgo/strict-effect-provide'], 'error');
  });

  it('is joined by house/no-bare-layer-provide as an error, which reports the bare form the effecttsgo rule misses', () => {
    assert.strictEqual(HOUSE_LINT.rules?.['house/no-bare-layer-provide'], 'error');
  });
});
