import { assert, describe, it } from '@effect/vitest';
import { Array, pipe, String } from 'effect';

import { managerEntries } from '#src/app/preset.ts';

describe('The shell as an addon', () => {
  it('adds its module after those of the other addons', () => {
    const names = Array.map(managerEntries(['/other/manager.js']), (entry) => {
      return pipe(entry, String.split('/'), Array.takeRight(2), Array.join('/'));
    });

    assert.deepStrictEqual(names, ['other/manager.js', 'ui/manager.ts']);
  });
});
