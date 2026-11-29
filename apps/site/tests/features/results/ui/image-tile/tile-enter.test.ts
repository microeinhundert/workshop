import { assert, describe, it } from '@effect/vitest';
import { Tuple } from 'effect';

import { tileEnter } from '#src/features/results/ui/image-tile/tile-enter.ts';

describe('Tile enter', () => {
  it.each(
    Tuple.make(
      {
        enter: 'rise',
        entered: 'rise',
        isScrolling: false,
      },
      {
        enter: 'rise',
        entered: 'none',
        isScrolling: true,
      },
      {
        enter: 'none',
        entered: 'none',
        isScrolling: false,
      },
    ),
  )('enters a tile of a grid that says $enter as $entered while scrolling is $isScrolling', ({ enter, entered, isScrolling }) => {
    assert.strictEqual(tileEnter(enter, isScrolling), entered);
  });
});
