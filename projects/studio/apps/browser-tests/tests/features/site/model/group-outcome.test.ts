import { assert, describe, it } from '@effect/vitest';

import { groupOutcomeOfKill, keepsEntry } from '#src/features/site/model/group-outcome.ts';

describe('the outcome of a group of a dev server', () => {
  it('says a delivered kill killed the group', () => {
    assert.strictEqual(groupOutcomeOfKill('delivered'), 'killed');
  });

  it('says a group that is gone by the time of the kill is gone', () => {
    assert.strictEqual(groupOutcomeOfKill('gone'), 'gone');
  });

  it('says a group that answers only a refusal (EPERM, as a group of zombies does on macOS) cannot be signalled', () => {
    assert.strictEqual(groupOutcomeOfKill('refused'), 'unsignallable');
  });

  it('keeps the entry only of a group whose state could not be settled', () => {
    assert.isTrue(keepsEntry('unknown'));
    assert.isFalse(keepsEntry('gone'));
    assert.isFalse(keepsEntry('killed'));
    assert.isFalse(keepsEntry('foreign'));
  });

  it('drops the entry of a group that answers only a refusal, which every later run would retry for ever', () => {
    assert.isFalse(keepsEntry('unsignallable'));
  });
});
