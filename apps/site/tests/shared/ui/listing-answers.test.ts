import { assert, describe, it } from '@effect/vitest';

import { ANSWERS_AFTER, isListingTransition, JOINED_ENTER } from '#src/shared/ui/listing-answers.ts';

describe('Listing answers', () => {
  it('counts a listing from never answered to answered again, and stays there', () => {
    const once = ANSWERS_AFTER.get('never');
    const again = ANSWERS_AFTER.get(once);

    assert.deepStrictEqual([once, again, ANSWERS_AFTER.get(again)], ['once', 'again', 'again']);
  });

  it('lets a joining item rise in only after the listing settled on a page after the first', () => {
    assert.deepStrictEqual([JOINED_ENTER.get('never'), JOINED_ENTER.get('once'), JOINED_ENTER.get('again')], ['none', 'none', 'rise']);
  });

  it('plays a change as a view transition only after the first page, and never while something open covers the listing', () => {
    assert.deepStrictEqual([isListingTransition('never', false), isListingTransition('once', false), isListingTransition('again', false), isListingTransition('again', true)], [false, true, true, false]);
  });
});
