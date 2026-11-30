import type { Html } from '@effect/ui/html';
import type { SnapshotId } from '@studio/image-search/shared/model/snapshot-id.ts';
import { Array } from 'effect';

import { SnapshotFavorites } from '#src/features/snapshots/ui/snapshot-favorites/snapshot-favorites.ts';
import { SnapshotsPageContent } from '#src/pages/snapshots/snapshots-page/snapshots-page-content.ts';
import { SnapshotsPageMessage, type SnapshotsPageProps } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import { favoritesOf, isFavoritesRoute, rejectedIdsOf, shownSnapshots, type SnapshotsPageResults } from '#src/pages/snapshots/snapshots-page/snapshots-page-state.ts';
import type { SnapshotQuery } from '#src/shared/model/snapshot-query.ts';
import { PAGE_INSET, PageInset } from '#src/shared/ui/page-inset/page-inset.ts';

/**
 * Options of {@link SnapshotsPageBody}: the filters the search runs with, the page's query results and its route, as its `props`.
 */
export interface SnapshotsPageBodyOptions {
  readonly props: {
    readonly isSavedAsDefaults: boolean;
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
 * The favorites page's body: the favorites in the gallery's layout.
 */
const SnapshotsPageFavoritesBody = (h: Html.H<typeof SnapshotsPageMessage.Type>, options: SnapshotsPageBodyOptions) => {
  const { results } = options.props;

  return PageInset(h, PAGE_INSET.full).children(
    SnapshotFavorites(h, {
      onCopyId: copiedSnapshotId,
      onFavorite: toggledFavorite,
      onOpen: openedSnapshot,
      onReject: rejectedSnapshot,
      onRequestMore: SnapshotsPageMessage.RequestedMoreSnapshots(),
      props: {
        items: shownSnapshots(true, results),
        result: results.favorites,
      },
    }),
  );
};

/**
 * The page's body: the favorites in the gallery's layout on the favorites page, otherwise the filters beside the gallery
 * of the search.
 */
export const SnapshotsPageBody = (h: Html.H<typeof SnapshotsPageMessage.Type>, options: SnapshotsPageBodyOptions) => {
  const { isSavedAsDefaults, query, results, route } = options.props;

  if (isFavoritesRoute(route)) {
    return SnapshotsPageFavoritesBody(h, options);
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
      favoriteIds: Array.map(favoritesOf(results.favorites), (favorite) => {
        return favorite.snapshot.id;
      }),
      isSavedAsDefaults,
      query,
      rejectedIds: rejectedIdsOf(results.rejections),
      result: results.snapshots,
    },
  });
};
