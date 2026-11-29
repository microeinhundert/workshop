import { assert, describe, it } from '@effect/vitest';

import { type ClassName, classNames } from '#src/shared/model/class-names.ts';

describe('Class names', () => {
  it.each<{
    readonly expected: string;
    readonly names: readonly ClassName[];
  }>([
    {
      expected: 'heading',
      names: ['heading'],
    },
    {
      expected: 'heading placement',
      names: ['heading', undefined, 'placement'],
    },
    {
      expected: 'heading compact',
      names: [
        'heading',
        {
          compact: true,
          wide: false,
        },
      ],
    },
    {
      expected: 'heading',
      names: [
        'heading',
        {
          compact: undefined,
        },
      ],
    },
    {
      expected: '',
      names: [undefined, {}],
    },
  ])('joins $names into "$expected"', ({ expected, names }) => {
    assert.strictEqual(classNames(...names), expected);
  });
});
