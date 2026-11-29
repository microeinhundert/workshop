import { assert, describe, it } from '@effect/vitest';

import { STAND_IN_IDS, standInIdsAt } from '#src/shared/model/stand-in-ids.ts';

describe('Stand-in ids', () => {
  it('names the one stand-in of a view', () => {
    assert.deepStrictEqual(STAND_IN_IDS, {
      draftId: 'stand-in',
      requestId: 'stand-in',
    });
  });

  it('keys each stand-in of a list apart by its request id, under the one stand-in draft', () => {
    assert.deepStrictEqual(
      [standInIdsAt(0), standInIdsAt(2)],
      [
        {
          draftId: 'stand-in',
          requestId: 'stand-in-0',
        },
        {
          draftId: 'stand-in',
          requestId: 'stand-in-2',
        },
      ],
    );
  });
});
