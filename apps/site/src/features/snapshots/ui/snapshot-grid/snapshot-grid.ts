import type { Html } from '@effect/ui/html';
import type { SnapshotId } from '@studio/image-search/shared/model/snapshot-id.ts';
import { originKeyOf } from '@studio/image-search/shared/model/snapshot-origins.ts';
import type { Snapshot } from '@studio/image-search/shared/model/snapshot.ts';
import { JustifiedVirtualGrid } from '@studio/ui/shared/ui/justified-virtual-grid/justified-virtual-grid.ts';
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
 * Options of {@link SnapshotGrid}: the messages a press on a snapshot (`onOpen`), on its Copy ID button (`onCopyId`) and its favorite and reject keys
 * (`onFavorite`, `onReject`) send, the message that asks for more (`onRequestMore`), and the snapshots in their order
 * with the ids of those that are favorites, as its `props`.
 */
export interface SnapshotGridOptions<Msg> {
  readonly onCopyId: (id: SnapshotId) => Msg;
  readonly onFavorite: (id: SnapshotId) => Msg;
  readonly onOpen: (id: SnapshotId) => Msg;
  readonly onReject: (id: SnapshotId) => Msg;
  readonly onRequestMore: Msg;
  readonly props: {
    readonly favoriteIds: readonly SnapshotId[];
    readonly items: readonly Snapshot[];
  };
}

/**
 * Options of {@link SnapshotGridTile}: the grid's messages, and the snapshot of the tile with whether it is a favorite, as
 * its `props`.
 */
interface SnapshotGridTileOptions<Msg> extends Omit<SnapshotGridOptions<Msg>, 'props'> {
  readonly props: SnapshotTileProps;
}

/**
 * The tile of one snapshot of the grid, whose messages name it.
 */
const SnapshotGridTile = <Msg>(h: Html.H<Msg>, options: SnapshotGridTileOptions<Msg>) => {
  const { snapshot } = options.props;

  return SnapshotTile(h, {
    onCopyId: options.onCopyId(snapshot.id),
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
