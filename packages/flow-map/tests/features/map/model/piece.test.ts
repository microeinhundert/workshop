import { assert, describe, it } from '@effect/vitest';

import { inRows, type Piece, piled, withAside } from '#src/features/map/model/piece.ts';

/**
 * A piece that writes its name and where it stands.
 */
const named = (name: string, width: number, height: number): Piece => {
  return {
    draw: (left, top) => {
      return `${name} at ${left}, ${top}; `;
    },
    height,
    width,
  };
};

describe('The pieces of an image', () => {
  it('stand one under another with a gap between them', () => {
    const pile = piled([named('a', 10, 20), named('b', 30, 5)], 4);

    assert.strictEqual(pile.draw(100, 200), 'a at 100, 200; b at 100, 224; ');
    assert.deepStrictEqual([pile.width, pile.height], [30, 29]);
  });

  it('take no room where there are none', () => {
    const pile = piled([], 4);

    assert.deepStrictEqual([pile.width, pile.height], [0, 0]);
  });

  it('stand side by side, each in the middle of its row, and begin a new row where one is full', () => {
    const rows = inRows([named('a', 40, 10), named('b', 40, 20), named('c', 40, 10)], {
      gap: 5,
      rowGap: 3,
      width: 100,
    });

    assert.strictEqual(rows.draw(0, 0), 'a at 0, 5; b at 45, 0; c at 0, 23; ');
    assert.strictEqual(rows.height, 33);
  });

  it('have what stands beside them at the right edge, in the middle of their first line', () => {
    const both = withAside(named('a', 60, 48), named('b', 20, 28), {
      above: -2,
      width: 100,
    });

    assert.strictEqual(both.draw(0, 0), 'a at 0, 0; b at 80, -2; ');
    assert.deepStrictEqual([both.width, both.height], [100, 48]);
  });

  it('have a row of their own where they are wider than it', () => {
    const rows = inRows([named('a', 200, 10), named('b', 20, 10)], {
      gap: 5,
      rowGap: 0,
      width: 100,
    });

    assert.strictEqual(rows.draw(0, 0), 'a at 0, 0; b at 0, 10; ');
  });
});
