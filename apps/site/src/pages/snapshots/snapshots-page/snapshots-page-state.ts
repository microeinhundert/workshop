import type { Component } from '@effect/ui';
import type { SnapshotId } from '@studio/image-search/shared/model/snapshot-id.ts';
import type { Snapshot } from '@studio/image-search/shared/model/snapshot.ts';
import { Array, Function, Option, Predicate, Schema, Struct } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import type { ListSnapshotFavorites, ListSnapshotRejections, ReadSnapshotPreferences } from '#src/features/snapshots/client/snapshot-choice-queries.ts';
import type { SearchSnapshots } from '#src/features/snapshots/client/snapshot-queries.ts';
import { DEFAULT_SNAPSHOT_PREFERENCES, type SnapshotFavorite, type SnapshotPreferences, SnapshotPreferencesSchema } from '#src/features/snapshots/model/snapshot-choices.ts';
import { searchedQuery } from '#src/features/snapshots/model/snapshot-searched-query.ts';
import { withoutRejected } from '#src/features/snapshots/model/snapshot-visible.ts';
import { galleryItems } from '#src/features/snapshots/ui/snapshot-gallery/snapshot-gallery.ts';
import type { SnapshotsPageModel, SnapshotsPageProps } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import type { CallFailure } from '#src/shared/model/call-failure.ts';
import { DEFAULT_SNAPSHOT_QUERY, type SnapshotQuery } from '#src/shared/model/snapshot-query.ts';

/**
 * Whether two sets of saved defaults are the same.
 */
const isSamePreferences = Schema.toEquivalence(SnapshotPreferencesSchema);

/**
 * Whether the route is the favorites page's.
 */
export const isFavoritesRoute = Predicate.isTagged('SnapshotFavorites');

/**
 * The results of the page's queries, as its `update` and `view` read them.
 */
export interface SnapshotsPageResults {
  readonly favorites: AsyncResult.AsyncResult<typeof ListSnapshotFavorites.success.Type, CallFailure>;
  readonly preferences: AsyncResult.AsyncResult<typeof ReadSnapshotPreferences.success.Type, CallFailure>;
  readonly rejections: AsyncResult.AsyncResult<typeof ListSnapshotRejections.success.Type, CallFailure>;
  readonly snapshots: AsyncResult.AsyncResult<Component.InfiniteData<typeof SearchSnapshots>, CallFailure>;
}

/**
 * The search defaults once they are known: the person's, or the filters' own when they could not be read, so a search
 * never waits on a failure. None while they load.
 */
export const preferencesOf = (result: SnapshotsPageResults['preferences']): Option.Option<SnapshotPreferences> => {
  if (AsyncResult.isFailure(result)) {
    return Option.some(DEFAULT_SNAPSHOT_PREFERENCES);
  }

  return AsyncResult.value(result);
};

/**
 * The favorites saved so far, newest first; none while they load or when they could not be read.
 */
export const favoritesOf = (result: SnapshotsPageResults['favorites']): readonly SnapshotFavorite[] => {
  return Option.match(AsyncResult.value(result), {
    onNone: Function.constant([]),
    onSome: Struct.get('favorites'),
  });
};

/**
 * The ids of the snapshots the person rejected; none while they load or when they could not be read.
 */
export const rejectedIdsOf = (result: SnapshotsPageResults['rejections']): readonly SnapshotId[] => {
  return Option.match(AsyncResult.value(result), {
    onNone: Function.constant([]),
    onSome: Struct.get('ids'),
  });
};

/**
 * The snapshots the page shows in the order it shows them, without those the person rejected: the favorites on the
 * favorites page, the gallery's pages otherwise.
 */
export const shownSnapshots = (isFavorites: boolean, results: SnapshotsPageResults): readonly Snapshot[] => {
  const rejected = rejectedIdsOf(results.rejections);

  if (isFavorites) {
    return withoutRejected(Array.map(favoritesOf(results.favorites), Struct.get('snapshot')), rejected);
  }

  return withoutRejected(galleryItems(results.snapshots), rejected);
};

/**
 * The filters the address names: its search but the snapshot its lightbox shows; the filters' defaults on the favorites
 * page, whose address names none.
 */
export const addressQuery = (props: typeof SnapshotsPageProps.Type): SnapshotQuery => {
  if (isFavoritesRoute(props.route)) {
    return DEFAULT_SNAPSHOT_QUERY;
  }

  return Struct.omit(props.route.search, ['snapshot']);
};

/**
 * The filters the search runs with: the address's, or the person's saved defaults while it names none (`searchedQuery`);
 * the address's while the defaults load, which the page's search waits for, so its filters show meanwhile.
 */
export const shownQuery = (props: typeof SnapshotsPageProps.Type, model: typeof SnapshotsPageModel.Type, results: SnapshotsPageResults): SnapshotQuery => {
  const address = addressQuery(props);

  return Option.getOrElse(
    searchedQuery({
      address,
      isTouched: model.isTouched,
      preferences: preferencesOf(results.preferences),
    }),
    Function.constant(address),
  );
};

/**
 * Whether the filters the search runs with, but its free text, are the defaults the person saved.
 */
export const isSavedAsDefaults = (query: SnapshotQuery, results: SnapshotsPageResults) => {
  return Option.exists(preferencesOf(results.preferences), (preferences) => {
    return isSamePreferences(preferences, Struct.omit(query, ['text']));
  });
};

/**
 * The filters the search runs with, none on the favorites page, which searches nothing, and while the defaults load for an
 * address that names no filter.
 */
export const searchedQueryOf = (props: typeof SnapshotsPageProps.Type, model: typeof SnapshotsPageModel.Type, results: Pick<SnapshotsPageResults, 'preferences'>): Option.Option<SnapshotQuery> => {
  if (isFavoritesRoute(props.route)) {
    return Option.none();
  }

  return searchedQuery({
    address: addressQuery(props),
    isTouched: model.isTouched,
    preferences: preferencesOf(results.preferences),
  });
};
