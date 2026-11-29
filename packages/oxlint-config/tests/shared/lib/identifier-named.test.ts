import { assert, describe, it } from '@effect/vitest';

import { isIdentifierNamed } from '#src/shared/lib/identifier-named.ts';

/**
 * A node of the given type and name.
 */
const node = (type: string, name: string) => {
  return {
    name,
    type,
  };
};

describe('identifier-named', () => {
  it('holds for an identifier of that name only', () => {
    assert.isTrue(isIdentifierNamed(node('Identifier', 'Effect'), 'Effect'));
    assert.isFalse(isIdentifierNamed(node('Identifier', 'Effect'), 'Layer'));
    assert.isFalse(isIdentifierNamed(node('PrivateIdentifier', 'Effect'), 'Effect'));
    assert.isFalse(
      isIdentifierNamed(
        {
          type: 'Literal',
        },
        'Effect',
      ),
    );
    assert.isFalse(isIdentifierNamed(null, 'Effect'));
    assert.isFalse(isIdentifierNamed(undefined, 'Effect'));
  });
});
