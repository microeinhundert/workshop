import { assert, describe, it } from '@effect/vitest';

import { isRuleName } from '#src/features/rule-scaffold/lib/rule-name.ts';

describe('isRuleName', () => {
  it('accepts a kebab-case rule name and refuses any other', () => {
    assert.isTrue(isRuleName('no-bare-ignore'));
    assert.isTrue(isRuleName('prefer-x2'));
    assert.isFalse(isRuleName('NoBareIgnore'));
    assert.isFalse(isRuleName('house/no-bare-ignore'));
    assert.isFalse(isRuleName('-leading'));
    assert.isFalse(isRuleName(''));
  });
});
