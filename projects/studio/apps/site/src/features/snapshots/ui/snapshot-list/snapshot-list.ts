import type { Html } from '@effect/ui/html';
import { LookupTable } from '@microeinhundert/effect-kit';
import { SnapshotsIcon } from '@microeinhundert/studio-icons/shared/ui/snapshots.ts';
import { StarIcon } from '@microeinhundert/studio-icons/shared/ui/star.ts';
import type { SnapshotId } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import type { Snapshot } from '@microeinhundert/studio-image-search/shared/model/snapshot.ts';
import { ButtonLink } from '@microeinhundert/studio-ui/shared/ui/button/button.ts';
import { LoadingRegion } from '@microeinhundert/studio-ui/shared/ui/loading/loading.ts';
import { Array, Function, Option, Struct } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import { SNAPSHOT_SAVED_EMPTY_COPY, type SnapshotSavedListKind } from '#src/features/snapshots/model/snapshot-saved-empty-copy.ts';
import { SnapshotGrid } from '#src/features/snapshots/ui/snapshot-grid/snapshot-grid.ts';
import type { CallFailure } from '#src/shared/model/call-failure.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { PageFailureCause } from '#src/shared/ui/page-failure/page-failure-cause.ts';
import { PageState } from '#src/shared/ui/page-state/page-state.ts';

import styles from '#src/features/snapshots/ui/snapshot-list/snapshot-list.module.css';

/**
 * The icon in the placeholder of each empty list of saved snapshots.
 */
const SNAPSHOT_SAVED_EMPTY_ICONS = LookupTable.make<SnapshotSavedListKind, typeof StarIcon>({
  collection: SnapshotsIcon,
  favorites: StarIcon,
});

/**
 * Options of {@link SnapshotList}.
 */
export interface SnapshotListOptions<Msg> {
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
   * The message the grid sends when it reaches its end.
   */
  readonly onRequestMore: Msg;
  /**
   * The message a press on "Try again" sends when the list failed to load.
   */
  readonly onRetry: Msg;
  /**
   * The snapshots to show, the saved list's result as its query holds it (a saved snapshot's list is favorites or one
   * collection's), which list it is, so that it says how to fill it while it is empty, the label of its loading region
   * and the ids of the snapshots that are favorites.
   */
  readonly props: {
    readonly empty: SnapshotSavedListKind;
    readonly favoriteIds: readonly SnapshotId[];
    readonly items: readonly Snapshot[];
    readonly label: string;
    readonly result: AsyncResult.AsyncResult<unknown, CallFailure>;
  };
}

/**
 * Options of {@link SnapshotListEmpty}.
 */
interface SnapshotListEmptyOptions {
  /**
   * Which list is empty.
   */
  readonly props: SnapshotSavedListKind;
}

/**
 * What the list shows while it is empty: the shared page state, with the list's own words and icon
 * and a way back to the gallery, where snapshots are found.
 */
const SnapshotListEmpty = <Msg>(h: Html.H<Msg>, options: SnapshotListEmptyOptions) => {
  const kind = options.props;

  return PageState(h, {
    action: [
      ButtonLink(h, {
        props: {
          href: StudioRoute.print(StudioRoute.Snapshots()),
          variant: 'secondary',
        },
      }).children('Browse snapshots'),
    ],
    icon: [SNAPSHOT_SAVED_EMPTY_ICONS.get(kind)(h)],
    props: SNAPSHOT_SAVED_EMPTY_COPY.get(kind),
  });
};

/**
 * The list once it is read: its empty state while there are none, otherwise the snapshots in justified rows.
 */
const SnapshotListRows = <Msg>(h: Html.H<Msg>, options: SnapshotListOptions<Msg>) => {
  const { empty, favoriteIds, items } = options.props;

  if (Array.isReadonlyArrayEmpty(items)) {
    return [
      SnapshotListEmpty(h, {
        props: empty,
      }),
    ];
  }

  return [
    h.div.class(styles.list).children(
      SnapshotGrid(h, {
        ...Struct.omit(options, ['onRetry', 'props']),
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
 * they could not be read, its empty state while there are none, and otherwise the snapshots in justified rows, whose
 * tiles open the same lightbox as the gallery's.
 */
export const SnapshotList = <Msg>(h: Html.H<Msg>, options: SnapshotListOptions<Msg>) => {
  const { label, result } = options.props;

  if (AsyncResult.isFailure(result) && result.pipe(AsyncResult.value, Option.isNone)) {
    return PageFailureCause(h, {
      onRetry: options.onRetry,
      props: result,
    });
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
