import { assert, describe, it } from '@effect/vitest';

import { startUnder } from '#src/features/results/model/library-listings.ts';
import type { LibraryQuery, LibraryStart } from '#src/shared/model/library-query.ts';
import { LibrarySearchSchema } from '#src/shared/model/library-search.ts';
import { ListingCursorSchema } from '#src/shared/model/listing-cursor.ts';

/**
 * A library query for the second page of a search of the favorites.
 */
const SEARCHED_FAVORITES: LibraryQuery = {
  cursor: ListingCursorSchema.make('older'),
  filter: 'favorites',
  search: LibrarySearchSchema.make('red coat'),
};

/**
 * The start of the page that query names.
 */
const SECOND_PAGE_OF_RED_COAT: LibraryStart = {
  cursor: ListingCursorSchema.make('older'),
  search: LibrarySearchSchema.make('red coat'),
};

describe('Library listings', () => {
  it('asks the listing of the query’s filter for the page and the search the query names', () => {
    assert.deepStrictEqual(startUnder('favorites', SEARCHED_FAVORITES), SECOND_PAGE_OF_RED_COAT);
  });

  it('asks the listing of another filter for nothing, which leaves its query disabled', () => {
    assert.isUndefined(startUnder(undefined, SEARCHED_FAVORITES));
  });
});
