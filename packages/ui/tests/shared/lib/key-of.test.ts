import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { isKeyOf } from '#src/shared/lib/key-of.ts';

/**
 * A table of exact keys.
 */
const TABLE = {
  gray8: 1,
  rgb8: 3,
};

describe('isKeyOf', () => {
  it('narrows a key the table holds', () => {
    assert.deepStrictEqual(
      Option.map(Option.liftPredicate('rgb8', isKeyOf(TABLE)), (known) => {
        return TABLE[known];
      }),
      Option.some(3),
    );
  });

  it('rejects a key the table lacks, including an inherited one', () => {
    assert.isFalse(isKeyOf(TABLE)('cmyk'));
    assert.isFalse(isKeyOf(TABLE)('toString'));
  });
});
