import { assert, describe, it } from '@effect/vitest';

import { isThrownDefect } from '#src/shared/model/thrown-defect.ts';

describe('isThrownDefect', () => {
  it.each([
    {
      defect: true,
      thrown: new TypeError('x is not a function'),
    },
    {
      defect: true,
      thrown: new ReferenceError('x is not defined'),
    },
    {
      defect: true,
      thrown: new RangeError('Invalid array length'),
    },
    {
      defect: false,
      thrown: new Error('No package.json found'),
    },
    {
      defect: false,
      thrown: new SyntaxError('Unexpected token'),
    },
    {
      defect: false,
      thrown: 'failed',
    },
    {
      defect: false,
      thrown: undefined,
    },
  ])('$thrown is a defect: $defect', ({ defect, thrown }) => {
    assert.strictEqual(isThrownDefect(thrown), defect);
  });
});
