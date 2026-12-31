import { assert, describe, it } from '@effect/vitest';
import { Array, Function } from 'effect';

import { keyed } from '#src/shared/model/keyed.ts';

/**
 * The keys of texts.
 */
const keysOf = (texts: readonly string[]) => {
  return Array.map(keyed(texts, Function.identity), ({ key }) => {
    return key;
  });
};

describe('The items of a list without IDs', () => {
  it('keep their keys when another comes before them', () => {
    assert.deepStrictEqual(Array.drop(keysOf(['new', 'check', 'print']), 1), keysOf(['check', 'print']));
  });

  it('have a key each where they say the same', () => {
    assert.strictEqual(Array.dedupe(keysOf(['print', 'print', 'print'])).length, 3);
  });
});
