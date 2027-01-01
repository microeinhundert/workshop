import { assert, describe, it } from '@effect/vitest';
import { Array } from 'effect';

import { callsOf, type Correction, toLookAt } from '#src/features/comparing/model/correction.ts';

/**
 * A correction with so many writes.
 */
const correctionOf = (name: string, count: number): Correction => {
  return {
    found: name,
    writes: Array.makeBy(count, (index) => {
      return {
        data: {},
        op: 'set',
        path: `log/${name}-${index}`,
      };
    }),
  };
};

/**
 * How many writes each call has.
 */
const sizesOf = (corrections: readonly Correction[]) => {
  return Array.map(callsOf(corrections), ({ length }) => {
    return length;
  });
};

describe('The calls that put the page right', () => {
  it('are none where nothing can be written', () => {
    assert.deepStrictEqual(callsOf([toLookAt('A merge that nobody can read')]), []);
  });

  it('are one while it takes everything', () => {
    assert.deepStrictEqual(sizesOf([correctionOf('oven', 25), toLookAt('A merge that nobody can read'), correctionOf('mill', 25)]), [50]);
  });

  it('never split what belongs together', () => {
    assert.deepStrictEqual(sizesOf([correctionOf('oven', 49), correctionOf('mill', 2), correctionOf('basket', 2)]), [49, 4]);
  });
});
