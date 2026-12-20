import { assert, describe, it } from '@effect/vitest';

import { pairedShots } from '#src/features/comparison/lib/shot-pairs.ts';

describe('Shot pairs', () => {
  it('pair each reference frame with the Unreal capture of the same name, the rest of the reference frames unpaired, both in order', () => {
    const pairs = pairedShots(['hall_2.109375s.png', 'floor_2.109375s.png', 'booth_17.109375s.png', 'notes.txt'], ['front.png', 'hall_2.109375s.png', 'booth_17.109375s.png', 'booth_17.109375s.json']);

    assert.deepStrictEqual(pairs, {
      paired: ['booth_17.109375s', 'hall_2.109375s'],
      unpaired: ['floor_2.109375s'],
    });
  });

  it('leave every reference frame unpaired where Unreal captured none of them', () => {
    assert.deepStrictEqual(pairedShots(['crane_5s.png'], []), {
      paired: [],
      unpaired: ['crane_5s'],
    });
  });
});
