import type { Html } from '@effect/ui/html';
import type { SnapshotId } from '@studio/image-search/shared/model/snapshot-id.ts';
import { originKeyOf } from '@studio/image-search/shared/model/snapshot-origins.ts';
import type { Snapshot } from '@studio/image-search/shared/model/snapshot.ts';
import { VirtualGrid } from '@studio/ui/shared/ui/virtual-grid/virtual-grid.ts';
import { Array, Option } from 'effect';

import { SnapshotTile, type SnapshotTileProps } from '#src/features/snapshots/ui/snapshot-tile/snapshot-tile.ts';
import { tileGridClass } from '#src/shared/ui/tile-grid/tile-grid.ts';

/**
 * How many snapshots the server draws: about two screens of rows.
 */
const FIRST_SCREEN_SNAPSHOTS = 24;

/**
 * Options of {@link SnapshotGrid}: the messages a press on a snapshot (`onOpen`) and its favorite and reject keys
 * (`onFavorite`, `onReject`) send, the message that asks for more (`onRequestMore`), and the snapshots in their order
 * with the ids of those that are favorites, as its `props`.
 */
export interface SnapshotGridOptions<Msg> {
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
    onFavorite: options.onFavorite(snapshot.id),
    onOpen: options.onOpen(snapshot.id),
    onReject: options.onReject(snapshot.id),
    props: options.props,
  });
};

/**
 * The snapshots as square tiles in the library's tile grid, so a tile keeps its size however many tiles its row holds,
 * and asking for more as the page scrolls to their end.
 */
export const SnapshotGrid = <Msg>(h: Html.H<Msg>, options: SnapshotGridOptions<Msg>) => {
  return VirtualGrid(h, {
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
      class: tileGridClass('images'),
      initialCount: FIRST_SCREEN_SNAPSHOTS,
      items: options.props.items,
      keep: Option.none(),
      keyOf: (snapshot) => {
        return originKeyOf(snapshot);
      },
    },
  });
};
