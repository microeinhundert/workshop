import { assert, describe, it } from '@effect/vitest';

import { headWith } from '#src/shared/model/look-head.ts';

describe('headWith', () => {
  it('keeps what others have put into a head, in front', () => {
    assert.strictEqual(headWith('<title>Theirs</title>', '<style></style>'), '<title>Theirs</title><style></style>');
  });

  it('is the shell’s part alone where nobody has', () => {
    assert.strictEqual(headWith(undefined, '<style></style>'), '<style></style>');
  });
});
