import { Array, Option, String } from 'effect';

import type { ListingPage } from '#src/features/generations/model/listing-views.ts';

/**
 * What a listing's count adds while older entries follow on another page.
 */
const MORE_BELOW = ' · more below';

/**
 * What an empty listing's placeholder says: its title, its explanation and its closing note.
 */
export interface EmptyListingCopy {
  readonly note: string;
  readonly text: string;
  readonly title: string;
}

/**
 * Whether a listing page lists nothing, so it shows its placeholder instead.
 */
export const isEmptyListing = (page: ListingPage) => {
  return Array.isReadonlyArrayEmpty(page.generations);
};

/**
 * The count a listing page shows of its entries, adding that more follow on another page when the page has a cursor.
 */
export const listingCount = (page: ListingPage, count: string) => {
  if (Option.isNone(page.nextCursor)) {
    return count;
  }

  return String.concat(count, MORE_BELOW);
};
