import { assert, describe, it } from '@effect/vitest';

import { HOUSE_LINT } from '#src/app/house-lint.ts';

describe('the strict-effect-provide entry of the preset', () => {
  it('is an error, since the playbook cites it as the rule that keeps Effect.provide(layer) at an entry point', () => {
    assert.strictEqual(HOUSE_LINT.rules?.['effecttsgo/strict-effect-provide'], 'error');
  });
});
