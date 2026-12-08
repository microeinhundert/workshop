import { assert, describe, it } from '@effect/vitest';

import { LibrarySearchSchema } from '#src/shared/model/library-search.ts';
import { ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';
import { groupsPageHref, libraryPageHref } from '#src/shared/ui/listing-pages.ts';

/**
 * The cursor of a later page.
 */
const NEXT = ListingCursorSchema.make('next');

describe('Listing pages', () => {
  it('addresses the library pages by their filter and cursor', () => {
    assert.deepStrictEqual(
      [
        libraryPageHref({}),
        libraryPageHref({
          cursor: NEXT,
          filter: 'favorites',
        }),
      ],
      ['/library', '/library?cursor=next&filter=favorites'],
    );
  });

  it('addresses the library pages by the words they search for', () => {
    assert.strictEqual(
      libraryPageHref({
        cursor: NEXT,
        search: LibrarySearchSchema.make('red coat'),
      }),
      '/library?cursor=next&search=red%20coat',
    );
  });

  it('addresses the groups pages by their cursor', () => {
    assert.deepStrictEqual([groupsPageHref(), groupsPageHref(NEXT)], ['/groups', '/groups?cursor=next']);
  });
});
