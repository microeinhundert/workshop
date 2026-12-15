import type { Component } from '@effect/ui';
import type { Snapshot, SnapshotId } from '@microeinhundert/studio-image-search';
import { Array, Boolean, Function, Option, Predicate, Schema, Struct } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import type { ListSnapshotFavorites, ListSnapshotRejections, ReadSnapshotPreferences } from '#src/features/snapshots/client/snapshot-choice-queries.ts';
import type { SnapshotChoice } from '#src/features/snapshots/client/snapshot-choice-saves.ts';
import type { SnapshotCollectionChoice } from '#src/features/snapshots/client/snapshot-collection-saves.ts';
import type { ListSnapshotCollectionMembers, ListSnapshotCollections, ListSnapshotMemberships } from '#src/features/snapshots/client/snapshot-collection-queries.ts';
import type { SearchSnapshots } from '#src/features/snapshots/client/snapshot-queries.ts';
import { namedSnapshotId, snapshotAddress } from '#src/features/snapshots/model/snapshot-address.ts';
import { DEFAULT_SNAPSHOT_PREFERENCES, type SnapshotPreferences, SnapshotPreferencesSchema } from '#src/features/snapshots/model/snapshot-choices.ts';
import { toggledFavorite } from '#src/features/snapshots/model/snapshot-favorite-choice.ts';
import { withChoice } from '#src/features/snapshots/model/snapshot-filter-choices.ts';
import { awaitedNext, lightboxPlace } from '#src/features/snapshots/model/snapshot-lightbox-place.ts';
import { favoritesOf, rejectedIdsOf } from '#src/features/snapshots/model/snapshot-query-values.ts';
import { isSameQuery, searchedQuery } from '#src/features/snapshots/model/snapshot-searched-query.ts';
import { withoutRejected } from '#src/features/snapshots/model/snapshot-visible.ts';
import type { SnapshotFilterChange } from '#src/features/snapshots/ui/snapshot-filters/snapshot-filters.ts';
import { galleryItems, hasMoreToLoad, isLoadingMore, moreFailure } from '#src/features/snapshots/ui/snapshot-gallery/snapshot-gallery.ts';
import { SnapshotsPageMessage, type SnapshotsPageModel, type SnapshotsPageProps } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { type CallFailure, settleCall } from '#src/shared/model/call-failure.ts';
import type { SnapshotCollectionId } from '#src/shared/model/identifiers.ts';
import { adoptedSnapshots, filteredSnapshots, namedSnapshot, type SnapshotCollectionRoute } from '#src/shared/model/routes/studio-route.ts';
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
 * Whether the route is the one collection's.
 */
export const isCollectionRoute = (route: typeof SnapshotsPageProps.Type.route): route is SnapshotCollectionRoute => {
  return Predicate.isTagged(route, 'SnapshotCollection');
};

/**
 * Whether the route is the search's, the one route whose address holds filters.
 */
export const isSearchRoute = Predicate.isTagged('Snapshots');

/**
 * The results of the page's queries, as its `update` and `view` read them.
 */
export interface SnapshotsPageResults {
  readonly collectionMembers: AsyncResult.AsyncResult<typeof ListSnapshotCollectionMembers.success.Type, CallFailure>;
  readonly collections: AsyncResult.AsyncResult<typeof ListSnapshotCollections.success.Type, CallFailure>;
  readonly favorites: AsyncResult.AsyncResult<typeof ListSnapshotFavorites.success.Type, CallFailure>;
  readonly memberships: AsyncResult.AsyncResult<typeof ListSnapshotMemberships.success.Type, CallFailure>;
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
 * The snapshots of the collection the page shows, newest first; none while they load or when they could not be read.
 */
export const collectionSnapshotsOf = (result: SnapshotsPageResults['collectionMembers']): readonly Snapshot[] => {
  return Option.match(AsyncResult.value(result), {
    onNone: Function.constant([]),
    onSome: ({ members }) => {
      return Array.map(members, Struct.get('snapshot'));
    },
  });
};

/**
 * The snapshots the route lists before the rejections leave out: the favorites on the favorites page, the collection's
 * on its page, the gallery's pages otherwise.
 */
const listedSnapshots = (route: typeof SnapshotsPageProps.Type.route, results: SnapshotsPageResults): readonly Snapshot[] => {
  if (isFavoritesRoute(route)) {
    return Array.map(favoritesOf(results.favorites), Struct.get('snapshot'));
  }

  if (isCollectionRoute(route)) {
    return collectionSnapshotsOf(results.collectionMembers);
  }

  return galleryItems(results.snapshots);
};

/**
 * The snapshots the page shows in the order it shows them, without those the person rejected: the favorites on the
 * favorites page, the collection's on its page, the gallery's pages otherwise.
 */
export const shownSnapshots = (route: typeof SnapshotsPageProps.Type.route, results: SnapshotsPageResults): readonly Snapshot[] => {
  return withoutRejected(listedSnapshots(route, results), rejectedIdsOf(results.rejections));
};

/**
 * The filters the address names: its search but the snapshot its lightbox shows; the filters' defaults on every page
 * but the search, whose address names none.
 */
export const addressQuery = (props: typeof SnapshotsPageProps.Type): SnapshotQuery => {
  if (!isSearchRoute(props.route)) {
    return DEFAULT_SNAPSHOT_QUERY;
  }

  return Struct.omit(props.route.search, ['snapshot']);
};

/**
 * The filters the search runs with: the address's, or the person's saved defaults while it names none
 * (`searchedQuery`); the address's while the defaults load, which the page's search waits for, so its filters show
 * meanwhile.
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
 * The filters the search runs with, none on a page that searches nothing (the favorites, the collections), and while
 * the defaults load for an address that names no filter.
 */
export const searchedQueryOf = (props: typeof SnapshotsPageProps.Type, model: typeof SnapshotsPageModel.Type, results: Pick<SnapshotsPageResults, 'preferences'>): Option.Option<SnapshotQuery> => {
  if (!isSearchRoute(props.route)) {
    return Option.none();
  }

  return searchedQuery({
    address: addressQuery(props),
    isTouched: model.isTouched,
    preferences: preferencesOf(results.preferences),
  });
};

/**
 * The snapshots the lightbox moves through: those the page shows, and the snapshot the lightbox kept (`card`) when a
 * save took it off them, last, so it stays open with its record and its toggles.
 */
const placeSnapshots = (route: typeof SnapshotsPageProps.Type.route, model: typeof SnapshotsPageModel.Type, results: SnapshotsPageResults): readonly Snapshot[] => {
  const listed = shownSnapshots(route, results);
  const shownId = Option.orElse(namedSnapshotId(snapshotAddress(route.search.snapshot)), Function.constant(model.shown));

  return Option.match(
    Option.filter(model.card, (card) => {
      return Option.contains(shownId, card.id);
    }),
    {
      onNone: Function.constant(listed),
      onSome: (card) => {
        return Array.unionWith(listed, [card], (first, second) => {
          return first.id === second.id;
        });
      },
    },
  );
};

/**
 * What the page knows of its lightbox, from its address, its Model and the snapshots it shows.
 */
export const placeOf = (props: typeof SnapshotsPageProps.Type, model: typeof SnapshotsPageModel.Type, results: SnapshotsPageResults) => {
  return lightboxPlace({
    address: namedSnapshotId(snapshotAddress(props.route.search.snapshot)),
    hasMoreToLoad: hasMoreToLoad(results.snapshots),
    remembered: model.shown,
    snapshots: placeSnapshots(props.route, model, results),
  });
};

/**
 * The title of the page the route names.
 */
export const pageTitle = (route: typeof SnapshotsPageProps.Type.route) => {
  if (isFavoritesRoute(route)) {
    return 'Favorite snapshots';
  }

  if (isCollectionRoute(route)) {
    return 'Snapshot collection';
  }

  if (Predicate.isTagged(route, 'SnapshotCollections')) {
    return 'Snapshot collections';
  }

  return 'Snapshots';
};

/**
 * The Model of a page that starts a visit: no save of a rating or notes under way, no filter touched, no snapshot
 * remembered and no path seen yet, which the Subscription's first report of the path the page shows fills in.
 */
export const initialModel = (): typeof SnapshotsPageModel.Type => {
  return {
    assessments: {},
    card: Option.none(),
    deleting: Option.none(),
    isTouched: false,
    lastCreatedId: Option.none(),
    loadingAfter: Option.none(),
    path: '',
    shown: Option.none(),
  };
};

/**
 * What the Subscription's report of the path the page shows changes in the Model: nothing while it is the path the
 * Model holds, as on a mount that history restored, else a visit of its own with the new path: no filter touched, no
 * snapshot remembered.
 */
export const pathChange = (model: typeof SnapshotsPageModel.Type, path: string): Partial<typeof SnapshotsPageModel.Type> => {
  if (path === model.path) {
    return {};
  }

  return {
    card: Option.none(),
    isTouched: false,
    lastCreatedId: Option.none(),
    loadingAfter: Option.none(),
    path,
    shown: Option.none(),
  };
};

/**
 * The Model history saves: the page's own, but for the saves of ratings and notes and of a deletion, whose runs a Back
 * or a reload does not restore, so no snapshot shows as saving and no deletion as in flight for good.
 */
export const restoredSnapshotsPageModel = (model: typeof SnapshotsPageModel.Type): typeof SnapshotsPageModel.Type => {
  return {
    ...model,
    assessments: {},
    card: Option.none(),
    deleting: Option.none(),
    loadingAfter: Option.none(),
  };
};

/**
 * Whether a save of a choice deleted the collection the page shows, so the page has nothing left to show.
 */
export const deletedShownCollection = (props: typeof SnapshotsPageProps.Type, choice: SnapshotChoice, failure: Option.Option<string>) => {
  const { route } = props;

  if (!isCollectionRoute(route) || !Predicate.isTagged(choice, 'Collection') || Option.isSome(failure)) {
    return false;
  }

  return Predicate.isTagged(choice.change, 'Delete') && choice.change.id === route.params.collectionId;
};

/**
 * The collection a choice deletes, none for any other choice.
 */
export const deletedCollectionId = (choice: SnapshotChoice): Option.Option<SnapshotCollectionId> => {
  if (!Predicate.isTagged(choice, 'Collection') || !Predicate.isTagged(choice.change, 'Delete')) {
    return Option.none();
  }

  return Option.some(choice.change.id);
};

/**
 * Whether the change deletes the collection whose deletion is already in flight.
 */
export const isDeletionInFlight = (deleting: Option.Option<SnapshotCollectionId>, change: SnapshotCollectionChoice) => {
  if (!Predicate.isTagged(change, 'Delete')) {
    return false;
  }

  return Option.contains(deleting, change.id);
};

/**
 * The collection whose deletion is in flight once the change is requested: the one it deletes, else the one before.
 */
export const startedDeletion = (deleting: Option.Option<SnapshotCollectionId>, change: SnapshotCollectionChoice) => {
  if (!Predicate.isTagged(change, 'Delete')) {
    return deleting;
  }

  return Option.some(change.id);
};

/**
 * The collection whose deletion is in flight once a save of the choice ended: none when the choice was a deletion.
 */
export const endedDeletion = (deleting: Option.Option<SnapshotCollectionId>, choice: SnapshotChoice) => {
  if (Option.isNone(deletedCollectionId(choice))) {
    return deleting;
  }

  return Option.none<SnapshotCollectionId>();
};

/**
 * The id of the collection a save made, none for another choice and for a save that failed.
 */
export const madeCollectionId = (choice: SnapshotChoice, failure: Option.Option<string>): Option.Option<SnapshotCollectionId> => {
  if (!Predicate.isTagged(choice, 'Collection') || !Predicate.isTagged(choice.change, 'Create') || Option.isSome(failure)) {
    return Option.none();
  }

  return Option.some(choice.change.id);
};

/**
 * What a save of a choice ends with, for the page's messages: the choice that was saved, and the message of the failure
 * that ended it, none when it succeeded.
 */
export const settledChoice = (choice: SnapshotChoice) => {
  return settleCall({
    onFailure: (message) => {
      return SnapshotsPageMessage.CompletedSaveSnapshotChoice({
        choice,
        failure: Option.some(message),
      });
    },
    onSuccess: () => {
      return SnapshotsPageMessage.CompletedSaveSnapshotChoice({
        choice,
        failure: Option.none(),
      });
    },
  });
};

/**
 * What a press of the favorite control of a snapshot chooses on the page: no favorite for one that is saved, else a
 * favorite with the record the page shows of it, none for a snapshot the page does not show.
 */
export const favoriteChoiceOf = (id: SnapshotId, page: SnapshotsPageUpdate) => {
  return toggledFavorite(id, {
    favorites: favoritesOf(page.queries.favorites),
    snapshots: placeSnapshots(page.props.route, page.model, page.queries),
  });
};

/**
 * Why the next page could not be loaded, while the lightbox that waited for it is released without a snapshot to move
 * to.
 */
export const failedAfterLoad = (page: SnapshotsPageUpdate, moves: Option.Option<readonly unknown[]>) => {
  const isReleased = Boolean.every([Option.isSome(page.model.loadingAfter), Option.exists(moves, Array.isReadonlyArrayEmpty)]);

  return Option.filter(moreFailure(page.queries.snapshots), Function.constant(isReleased));
};

/**
 * The commands the gallery's changed pages call for while the lightbox waits for the next page: none while it is still
 * on its way, else the move to the first snapshot of the page, if it brought one.
 */
export const movedAfterLoad = (page: SnapshotsPageUpdate) => {
  const place = placeOf(page.props, page.model, page.queries);

  return Option.flatMap(page.model.loadingAfter, awaitedNext(place, isLoadingMore(page.queries.snapshots))).pipe(
    Option.map((next) => {
      return Array.map(Option.toArray(next), ({ id }) => {
        return namedSnapshot(page.props.route, id);
      });
    }),
  );
};

/**
 * What a handler of the page's `update` reads of itself: its Model, its props and the results of its queries, which its
 * context `$` holds as they are.
 */
export interface SnapshotsPageUpdate {
  readonly model: typeof SnapshotsPageModel.Type;
  readonly props: typeof SnapshotsPageProps.Type;
  readonly queries: SnapshotsPageResults;
}

/**
 * The command that writes a changed filter to the address, none off the search, whose address holds no filter: all the
 * filters the search runs with while the person's saved defaults stand in for an address that names none, so the first
 * change keeps them, and the changed filter alone otherwise.
 */
export const filterWrite = (page: SnapshotsPageUpdate, change: SnapshotFilterChange) => {
  const { model, props, queries: results } = page;
  const { route } = props;

  if (!isSearchRoute(route)) {
    return Option.none();
  }

  const shown = shownQuery(props, model, results);
  const changed = withChoice(shown, change.name, change.value);

  if (!isSameQuery(shown, addressQuery(props))) {
    return Option.some(adoptedSnapshots(route, changed));
  }

  return Option.some(filteredSnapshots(route, change.name, changed));
};
