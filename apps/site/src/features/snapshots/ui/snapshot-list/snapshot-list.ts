import type { Html } from '@effect/ui/html';
import type { SnapshotId } from '@studio/image-search/shared/model/snapshot-id.ts';
import type { Snapshot } from '@studio/image-search/shared/model/snapshot.ts';
import { LoadingRegion } from '@studio/ui/shared/ui/loading/loading.ts';
import { Array, Function, Option, Struct } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { SnapshotGrid } from '#src/features/snapshots/ui/snapshot-grid/snapshot-grid.ts';
import { type CallFailure, causeFailureMessage } from '#src/shared/model/call-failure.ts';

import styles from '#src/features/snapshots/ui/snapshot-list/snapshot-list.module.css';

/**
 * Options of {@link SnapshotList}: the messages a press on a snapshot (`onOpen`), its Copy ID button (`onCopyId`) and its
 * favorite and reject keys (`onFavorite`, `onReject`) send, the message the grid sends when it reaches its end
 * (`onRequestMore`), and, as its `props`, the snapshots to show, the saved list's result as its query holds it (a
 * saved snapshot's list is favorites or one collection's), what it says while it is empty, the label of its loading
 * region and the ids of the snapshots that are favorites.
 */
export interface SnapshotListOptions<Msg> {
  readonly onCopyId: (id: SnapshotId) => Msg;
  readonly onFavorite: (id: SnapshotId) => Msg;
  readonly onOpen: (id: SnapshotId) => Msg;
  readonly onReject: (id: SnapshotId) => Msg;
  readonly onRequestMore: Msg;
  readonly props: {
    readonly empty: string;
    readonly favoriteIds: readonly SnapshotId[];
    readonly items: readonly Snapshot[];
    readonly label: string;
    readonly result: AsyncResult.AsyncResult<unknown, CallFailure>;
  };
}

/**
 * The list once it is read: a note while there are none, otherwise the snapshots in justified rows.
 */
const SnapshotListRows = <Msg>(h: Html.H<Msg>, options: SnapshotListOptions<Msg>) => {
  const { empty, favoriteIds, items } = options.props;

  if (Array.isReadonlyArrayEmpty(items)) {
    return [h.p.class(styles.empty).children(empty)];
  }

  return [
    h.div.class(styles.list).children(
      SnapshotGrid(h, {
        ...Struct.omit(options, ['props']),
        props: {
          favoriteIds,
          items,
        },
      }),
    ),
  ];
};

/**
 * The saved snapshots in the gallery's layout: a loading region while they load, the failure's message as an alert when
 * they could not be read, a note while there are none, and otherwise the snapshots in justified rows, whose tiles open
 * the same lightbox as the gallery's.
 */
export const SnapshotList = <Msg>(h: Html.H<Msg>, options: SnapshotListOptions<Msg>) => {
  const { label, result } = options.props;

  if (AsyncResult.isFailure(result) && result.pipe(AsyncResult.value, Option.isNone)) {
    return h.p.attr('role', 'alert').class(styles.failure).children(causeFailureMessage(result.cause));
  }

  return LoadingRegion(h, {
    props: {
      isLoading: !AsyncResult.isSuccess(result),
      label,
    },
    view: result.pipe(
      AsyncResult.value,
      Option.match({
        onNone: Function.constant([]),
        onSome: () => {
          return SnapshotListRows(h, options);
        },
      }),
    ),
  });
};
