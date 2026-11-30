import type { Html } from '@effect/ui/html';
import type { SnapshotId } from '@studio/image-search/shared/model/snapshot-id.ts';
import type { Snapshot } from '@studio/image-search/shared/model/snapshot.ts';
import { LoadingRegion } from '@studio/ui/shared/ui/loading/loading.ts';
import { Array, Function, Option, Struct } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import type { ListSnapshotFavorites } from '#src/features/snapshots/client/snapshot-choice-queries.ts';
import { SnapshotGrid } from '#src/features/snapshots/ui/snapshot-grid/snapshot-grid.ts';
import { type CallFailure, causeFailureMessage } from '#src/shared/model/call-failure.ts';

import styles from '#src/features/snapshots/ui/snapshot-favorites/snapshot-favorites.module.css';

/**
 * Options of {@link SnapshotFavorites}: the messages a press on a snapshot (`onOpen`) and its favorite and reject keys
 * (`onFavorite`, `onReject`) send, the message the grid sends when it reaches its end (`onRequestMore`), and the
 * saved favorites as their query holds them with the snapshots to show, which are the favorites without those the person
 * rejected, as its `props`.
 */
export interface SnapshotFavoritesOptions<Msg> {
  readonly onCopyId: (id: SnapshotId) => Msg;
  readonly onFavorite: (id: SnapshotId) => Msg;
  readonly onOpen: (id: SnapshotId) => Msg;
  readonly onReject: (id: SnapshotId) => Msg;
  readonly onRequestMore: Msg;
  readonly props: {
    readonly items: readonly Snapshot[];
    readonly result: AsyncResult.AsyncResult<typeof ListSnapshotFavorites.success.Type, CallFailure>;
  };
}

/**
 * What the favorites say while they hold no snapshot.
 */
const EMPTY = 'No favorites yet. Press F on a snapshot to save it here.';

/**
 * The favorites once they are read: a note while there are none, otherwise the snapshots in justified rows.
 */
const SnapshotFavoritesRows = <Msg>(h: Html.H<Msg>, options: SnapshotFavoritesOptions<Msg>) => {
  const { items } = options.props;

  if (Array.isReadonlyArrayEmpty(items)) {
    return [h.p.class(styles.empty).children(EMPTY)];
  }

  return [
    h.div.class(styles.favorites).children(
      SnapshotGrid(h, {
        onCopyId: options.onCopyId,
        onFavorite: options.onFavorite,
        onOpen: options.onOpen,
        onReject: options.onReject,
        onRequestMore: options.onRequestMore,
        props: {
          favoriteIds: Array.map(items, Struct.get('id')),
          items,
        },
      }),
    ),
  ];
};

/**
 * The favorite snapshots in the gallery's layout, newest first: a loading region while they load, the failure's message
 * as an alert when they could not be read, a note while there are none, and otherwise the snapshots in justified rows, whose
 * tiles open the same lightbox as the gallery's.
 */
export const SnapshotFavorites = <Msg>(h: Html.H<Msg>, options: SnapshotFavoritesOptions<Msg>) => {
  const { result } = options.props;

  if (AsyncResult.isFailure(result) && result.pipe(AsyncResult.value, Option.isNone)) {
    return h.p.attr('role', 'alert').class(styles.failure).children(causeFailureMessage(result.cause));
  }

  return LoadingRegion(h, {
    props: {
      isLoading: !AsyncResult.isSuccess(result),
      label: 'Loading favorites',
    },
    view: result.pipe(
      AsyncResult.value,
      Option.match({
        onNone: Function.constant([]),
        onSome: () => {
          return SnapshotFavoritesRows(h, options);
        },
      }),
    ),
  });
};
