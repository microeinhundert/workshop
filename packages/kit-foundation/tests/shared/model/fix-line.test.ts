import { assert, describe, it } from '@effect/vitest';

import { withFixLine } from '#src/shared/model/fix-line.ts';

describe('Fix line', () => {
  it('puts the fix on a line of its own after the message', () => {
    assert.strictEqual(
      withFixLine({
        fix: 'Remove one of them.',
        message: 'The folder holds both files.',
      }),
      'The folder holds both files.\nFix: Remove one of them.',
    );
  });
});
