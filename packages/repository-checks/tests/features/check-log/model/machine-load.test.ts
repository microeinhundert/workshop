import { assert, describe, it } from '@effect/vitest';
import { unindent } from '@microeinhundert/effect-kit';
import { Option } from 'effect';

import { loadIn } from '#src/features/check-log/model/machine-load.ts';

describe('loadIn', () => {
  it('takes the last minute of each line, as macOS and as Linux write it', () => {
    const samples = unindent`
      1:12  up 1 day, 11:47, 2 users, load averages: 66.00 54.78 44.55
      01:12:10 up 1 day, 11:47,  2 users,  load average: 34.00, 54.78, 44.55
    `;

    assert.deepStrictEqual(
      loadIn(samples),
      Option.some({
        average: 50,
        most: 66,
      }),
    );
  });

  it('tells none where nothing was noted', () => {
    assert.deepStrictEqual(loadIn(''), Option.none());
  });
});
