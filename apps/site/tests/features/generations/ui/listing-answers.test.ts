import { assert, describe, it } from '@effect/vitest';

import { ANSWERS_AFTER, JOINED_ENTER } from '#src/features/generations/ui/listing-answers.ts';

describe('Listing answers', () => {
  it('counts a listing from never answered to answered again, and stays there', () => {
    const once = ANSWERS_AFTER.never;
    const again = ANSWERS_AFTER[once];

    assert.deepStrictEqual([once, again, ANSWERS_AFTER[again]], ['once', 'again', 'again']);
  });

  it('lets a joining item rise in only after the listing settled on a page after the first', () => {
    assert.deepStrictEqual([JOINED_ENTER.never, JOINED_ENTER.once, JOINED_ENTER.again], ['none', 'none', 'rise']);
  });
});
