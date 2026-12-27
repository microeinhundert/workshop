import { assert, describe, it } from '@effect/vitest';
import { HashSet, Option } from 'effect';

import { staleEntry } from '#src/features/attach/model/stale-entry.ts';
import { BEFORE_COMMIT } from '#tests/helpers/attach-scenario.ts';
import { COMMITTED_AT } from '#tests/helpers/fake-world.ts';

/**
 * An entry of one file, `é.txt`, written before the commit, its name as macOS may give it: the accent apart from its
 * letter.
 */
const ACCENTED = {
  places: [
    {
      source: '/repository/e\u0301.txt',
      written: Option.some(BEFORE_COMMIT),
    },
  ],
  shown: 'e\u0301.txt',
};

describe('Stale entries', () => {
  it('knows a tracked file by its name however the disk writes an accent', () => {
    const stale = staleEntry([ACCENTED], HashSet.make('/repository/\u00e9.txt'), COMMITTED_AT);

    assert.deepStrictEqual(stale, Option.none());
  });

  it('takes nothing for stale where the disk keeps no time', () => {
    const timeless = {
      places: [
        {
          source: '/repository/dist/widgets',
          written: Option.none(),
        },
      ],
      shown: 'dist/widgets',
    };

    const stale = staleEntry([timeless], HashSet.empty(), COMMITTED_AT);

    assert.deepStrictEqual(stale, Option.none());
  });
});
