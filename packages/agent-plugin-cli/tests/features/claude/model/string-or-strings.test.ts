import { assert, describe, it } from '@effect/vitest';

import { isStringOrStrings } from '#src/features/claude/model/string-or-strings.ts';

describe('Claude lists of names', () => {
  it('takes a string or an array of strings as a list of names', () => {
    assert.isTrue(isStringOrStrings('./a'));
    assert.isTrue(isStringOrStrings(['./a', './b']));
    assert.isTrue(isStringOrStrings([]));
    assert.isFalse(isStringOrStrings(['./a', 1]));
    assert.isFalse(isStringOrStrings({}));
    assert.isFalse(isStringOrStrings(1));
  });
});
