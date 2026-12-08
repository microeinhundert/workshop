import { Array, type DateTime, Match, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import type { ListingPage } from '#src/features/generations/model/listing-views.ts';
import { pageImages } from '#src/features/results/model/library-images.ts';
import type { StreamFailure } from '#src/shared/model/call-failure.ts';
import type { LibraryFilter } from '#src/shared/model/library-filter.ts';
import { type LibraryQuery, libraryStart } from '#src/shared/model/library-query.ts';

/**
 * The result of a library listing query: a page of images, or the failure of its stream.
 */
export type LibraryListing = AsyncResult.AsyncResult<ListingPage, StreamFailure>;

/**
 * The arguments of the listing of the given filter: where the page the library query names starts while it names that
 * filter, none otherwise, which leaves the query disabled.
 */
export const startUnder = (filter: LibraryFilter, query: LibraryQuery) => {
  return Option.getOrUndefined(
    Option.liftPredicate(libraryStart(query), () => {
      return query.filter === filter;
    }),
  );
};

/**
 * The result of the listing the library query's filter names: the favorites, or every image.
 */
export const shownListing = <Result>(query: LibraryQuery, listings: { readonly favorites: Result; readonly images: Result }) => {
  return Match.value(query.filter).pipe(
    Match.when('favorites', () => {
      return listings.favorites;
    }),
    Match.orElse(() => {
      return listings.images;
    }),
  );
};

/**
 * The images of a listing, once it holds a page; none otherwise.
 */
export const listedImages = (listing: LibraryListing, zone: Option.Option<DateTime.TimeZone>) => {
  return Option.getOrElse(
    Option.map(AsyncResult.value(listing), (page) => {
      return pageImages(page, zone);
    }),
    Array.empty,
  );
};

/**
 * The page of a listing once it settled on it: none while it loads or fetches again.
 */
export const settledPage = (listing: LibraryListing) => {
  return Option.filter(AsyncResult.value(listing), () => {
    return !listing.waiting;
  });
};
