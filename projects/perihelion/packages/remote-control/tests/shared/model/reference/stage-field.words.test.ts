import { assert, describe, it } from '@effect/vitest';
import { Option } from 'effect';

import { StageValue, wordsOf } from '#src/shared/model/reference/stage-field.ts';

describe('The words of a field', () => {
  it('reads the words of a list’s elements, through lists in lists', () => {
    const words = [
      {
        name: 'in-crowd',
        wireName: 'InCrowd',
      },
    ];

    const list = StageValue.List({
      element: StageValue.List({
        element: StageValue.Words({
          words,
        }),
        least: Option.none(),
        most: Option.none(),
      }),
      least: Option.none(),
      most: Option.none(),
    });

    assert.deepStrictEqual(wordsOf(list), words);
  });
});
