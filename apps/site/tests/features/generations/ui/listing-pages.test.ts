import { assert, describe, it } from '@effect/vitest';

import { groupsPageHref, isNewestPage, libraryPageHref } from '#src/features/generations/ui/listing-pages.ts';
import { ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';

/**
 * The cursor of a later page.
 */
const NEXT = ListingCursorSchema.make('next');

describe('Listing pages', () => {
  it('addresses the library pages by their filter and cursor', () => {
    assert.deepStrictEqual([libraryPageHref(undefined), libraryPageHref('favorites', NEXT)], ['/generations', '/generations?cursor=next&filter=favorites']);
  });

  it('addresses the groups pages by their cursor', () => {
    assert.deepStrictEqual([groupsPageHref(), groupsPageHref(NEXT)], ['/groups', '/groups?cursor=next']);
  });

  it('tells the newest page from a later one by its cursor', () => {
    assert.deepStrictEqual(
      [
        isNewestPage({}),
        isNewestPage({
          cursor: NEXT,
        }),
      ],
      [true, false],
    );
  });
});
