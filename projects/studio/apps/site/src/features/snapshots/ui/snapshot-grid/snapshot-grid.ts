import type { Html } from '@effect/ui/html';
import type { SnapshotId } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { originKeyOf } from '@microeinhundert/studio-image-search/shared/model/snapshot-origins.ts';
import type { Snapshot } from '@microeinhundert/studio-image-search/shared/model/snapshot.ts';
import { JustifiedVirtualGrid } from '@microeinhundert/studio-ui/shared/ui/justified-virtual-grid/justified-virtual-grid.ts';
import { Array, Option } from 'effect';

import { SnapshotTile, type SnapshotTileProps } from '#src/features/snapshots/ui/snapshot-tile/snapshot-tile.ts';

/**
 * How many snapshots the server draws: about two screens of rows.
 */
const FIRST_SCREEN_SNAPSHOTS = 24;

/**
 * How tall a row of the grid aims to be, in pixels.
 */
const ROW_HEIGHT = 240;

/**
 * How wide the grid is taken to be until it is measured: a laptop screen within its gutters.
 */
const ESTIMATED_WIDTH = 1200;

/**
 * Options of {@link SnapshotGrid}.
 */
export interface SnapshotGridOptions<Msg> {
  /**
   * The message the favorite key sends.
   */
  readonly onFavorite: (id: SnapshotId) => Msg;
  /**
   * The message a press on a snapshot sends.
   */
  readonly onOpen: (id: SnapshotId) => Msg;
  /**
   * The message the reject key sends.
   */
  readonly onReject: (id: SnapshotId) => Msg;
  /**
   * The message that asks for more.
   */
  readonly onRequestMore: Msg;
  /**
   * The snapshots in their order with the ids of those that are favorites.
   */
  readonly props: {
    readonly favoriteIds: readonly SnapshotId[];
    readonly items: readonly Snapshot[];
  };
}

/**
 * Options of {@link SnapshotGridTile}: the grid's messages and the tile's props.
 */
interface SnapshotGridTileOptions<Msg> extends Omit<SnapshotGridOptions<Msg>, 'props'> {
  /**
   * The snapshot of the tile with whether it is a favorite.
   */
  readonly props: SnapshotTileProps;
}

/**
 * The tile of one snapshot of the grid, whose messages name it.
 */
const SnapshotGridTile = <Msg>(h: Html.H<Msg>, options: SnapshotGridTileOptions<Msg>) => {
  const { snapshot } = options.props;

  return SnapshotTile(h, {
    onFavorite: options.onFavorite(snapshot.id),
    onOpen: options.onOpen(snapshot.id),
    onReject: options.onReject(snapshot.id),
    props: options.props,
  });
};

/**
 * The snapshots in justified rows, each keeping its preview's aspect ratio, and asking for more as the page scrolls to
 * their end.
 */
export const SnapshotGrid = <Msg>(h: Html.H<Msg>, options: SnapshotGridOptions<Msg>) => {
  return JustifiedVirtualGrid(h, {
    cell: (snapshot: Snapshot) => {
      return SnapshotGridTile(h, {
        ...options,
        props: {
          isFavorite: Array.contains(options.props.favoriteIds, snapshot.id),
          snapshot,
        },
      });
    },
    key: 'snapshots',
    onReachEnd: options.onRequestMore,
    props: {
      class: '',
      estimatedWidth: ESTIMATED_WIDTH,
      initialCount: FIRST_SCREEN_SNAPSHOTS,
      items: options.props.items,
      keepKey: Option.none(),
      keyOf: (snapshot) => {
        return originKeyOf(snapshot);
      },
      ratioOf: (snapshot) => {
        return snapshot.thumbnail.width / snapshot.thumbnail.height;
      },
      rowHeight: ROW_HEIGHT,
    },
  });
};
