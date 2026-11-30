import type { Html } from '@effect/ui/html';
import type { SnapshotId } from '@studio/image-search/shared/model/snapshot-id.ts';
import { Array, Option, Predicate } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import type { SnapshotCollectionChoice } from '#src/features/snapshots/client/snapshot-collection-saves.ts';
import { favoritesOf, rejectedIdsOf } from '#src/features/snapshots/model/snapshot-query-values.ts';
import { SnapshotCollectionTools } from '#src/features/snapshots/ui/snapshot-collection-tools/snapshot-collection-tools.ts';
import { SnapshotCollections } from '#src/features/snapshots/ui/snapshot-collections/snapshot-collections.ts';
import { SnapshotList } from '#src/features/snapshots/ui/snapshot-list/snapshot-list.ts';
import { SnapshotsPageContent } from '#src/pages/snapshots/snapshots-page/snapshots-page-content.ts';
import { SnapshotsPageMessage, type SnapshotsPageProps } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { isCollectionRoute, isFavoritesRoute, shownSnapshots, type SnapshotsPageResults } from '#src/pages/snapshots/snapshots-page/snapshots-page-state.ts';
import type { SnapshotCollectionId } from '#src/shared/model/identifiers.ts';
import type { SnapshotQuery } from '#src/shared/model/snapshot-query.ts';
import { PAGE_INSET, PageInset } from '#src/shared/ui/page-inset/page-inset.ts';

/**
 * Options of {@link SnapshotsPageBody}: the filters the search runs with, the page's query results and its route, as its `props`.
 */
export interface SnapshotsPageBodyOptions {
  readonly props: {
    readonly isSavedAsDefaults: boolean;
    readonly lastCreatedId: Option.Option<SnapshotCollectionId>;
    readonly query: SnapshotQuery;
    readonly results: SnapshotsPageResults;
    readonly route: typeof SnapshotsPageProps.Type.route;
  };
}

/**
 * The message for a press on the snapshot of an id.
 */
const openedSnapshot = (id: SnapshotId) => {
  return SnapshotsPageMessage.OpenedSnapshot({
    id,
  });
};

/**
 * The message for a press on the Copy ID button of the snapshot of an id.
 */
const copiedSnapshotId = (id: SnapshotId) => {
  return SnapshotsPageMessage.RequestedCopySnapshotId({
    id,
  });
};

/**
 * The message for the key F on the tile of the snapshot of an id.
 */
const toggledFavorite = (id: SnapshotId) => {
  return SnapshotsPageMessage.RequestedToggleFavoriteSnapshot({
    id,
  });
};

/**
 * The message for the key R on the tile of the snapshot of an id.
 */
const rejectedSnapshot = (id: SnapshotId) => {
  return SnapshotsPageMessage.RequestedRejectSnapshot({
    id,
  });
};

/**
 * The ids of the snapshots the person saved as favorites.
 */
const favoriteIdsOf = (results: SnapshotsPageResults) => {
  return Array.map(favoritesOf(results.favorites), (favorite) => {
    return favorite.snapshot.id;
  });
};

/**
 * The message for a change of the collections a person asked for.
 */
const changedCollections = (change: SnapshotCollectionChoice) => {
  return SnapshotsPageMessage.RequestedCollectionChoice({
    change,
  });
};

/**
 * What a saved list says while it is empty, the label of its loading region and the query result it waits for: the
 * favorites', or the collection's.
 */
const listingOf = (route: typeof SnapshotsPageProps.Type.route, results: SnapshotsPageResults) => {
  if (isFavoritesRoute(route)) {
    return {
      empty: 'No favorites yet. Press F on a snapshot to save it here.',
      label: 'Loading favorites',
      result: results.favorites,
    };
  }

  return {
    empty: 'No snapshots in this collection yet. Open a snapshot, then press the collection to add it.',
    label: 'Loading the collection',
    result: results.collectionMembers,
  };
};

/**
 * The snapshots of the page in the gallery's layout, newest first, as the favorites page and a collection's page list
 * them, with what the list says while it is empty and the query result it waits for.
 */
const SnapshotsPageList = (h: Html.H<typeof SnapshotsPageMessage.Type>, options: SnapshotsPageBodyOptions) => {
  const { results, route } = options.props;

  return SnapshotList(h, {
    onCopyId: copiedSnapshotId,
    onFavorite: toggledFavorite,
    onOpen: openedSnapshot,
    onReject: rejectedSnapshot,
    onRequestMore: SnapshotsPageMessage.RequestedMoreSnapshots(),
    props: {
      ...listingOf(route, results),
      favoriteIds: favoriteIdsOf(results),
      items: shownSnapshots(route, results),
    },
  });
};

/**
 * The tools of the collection a collection page lists, once it has loaded: none before. They are keyed by the
 * collection's id and name, so another collection, or a rename that was saved, starts them again from the name it has.
 */
const SnapshotsPageCollectionTools = (h: Html.H<typeof SnapshotsPageMessage.Type>, options: SnapshotsPageBodyOptions) => {
  return options.props.results.collectionMembers.pipe(
    AsyncResult.value,
    Option.map(({ collection }) => {
      return SnapshotCollectionTools(h, {
        key: `${collection.id}:${collection.name}`,
        onEmit: {
          RequestedCollection: ({ change }) => {
            return changedCollections(change);
          },
        },
        props: {
          collection,
        },
      });
    }),
    Option.toArray,
  );
};

/**
 * The body of the pages that list saved snapshots in the gallery's layout: the favorites, and a collection with its
 * tools above the list.
 */
const SnapshotsPageSavedBody = (h: Html.H<typeof SnapshotsPageMessage.Type>, options: SnapshotsPageBodyOptions) => {
  return PageInset(h, PAGE_INSET.full).children(...SnapshotsPageCollectionTools(h, options), SnapshotsPageList(h, options));
};

/**
 * The body of the list of the collections: the form that makes one above the collections, each a link to its page.
 */
const SnapshotsPageCollectionsBody = (h: Html.H<typeof SnapshotsPageMessage.Type>, options: SnapshotsPageBodyOptions) => {
  return PageInset(h, PAGE_INSET.full).children(
    SnapshotCollections(h, {
      onRequest: changedCollections,
      props: {
        lastCreatedId: options.props.lastCreatedId,
        result: options.props.results.collections,
      },
    }),
  );
};

/**
 * The page's body: the favorites or a collection in the gallery's layout, the person's collections, otherwise the
 * filters beside the gallery of the search.
 */
export const SnapshotsPageBody = (h: Html.H<typeof SnapshotsPageMessage.Type>, options: SnapshotsPageBodyOptions) => {
  const { isSavedAsDefaults, query, results, route } = options.props;

  if (isFavoritesRoute(route) || isCollectionRoute(route)) {
    return SnapshotsPageSavedBody(h, options);
  }

  if (Predicate.isTagged(route, 'SnapshotCollections')) {
    return SnapshotsPageCollectionsBody(h, options);
  }

  return SnapshotsPageContent(h, {
    onChangeFilter: SnapshotsPageMessage.ChangedSnapshotFilter,
    onCopyId: copiedSnapshotId,
    onFavorite: toggledFavorite,
    onOpen: openedSnapshot,
    onReject: rejectedSnapshot,
    onRequestMore: SnapshotsPageMessage.RequestedMoreSnapshots(),
    onSaveDefaults: SnapshotsPageMessage.ClickedSaveDefaults(),
    props: {
      favoriteIds: favoriteIdsOf(results),
      isSavedAsDefaults,
      query,
      rejectedIds: rejectedIdsOf(results.rejections),
      result: results.snapshots,
    },
  });
};
