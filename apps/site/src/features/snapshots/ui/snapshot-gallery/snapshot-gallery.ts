import type { Component } from '@effect/ui';
import type { Html } from '@effect/ui/html';
import type { SnapshotId } from '@studio/image-search/shared/model/snapshot-id.ts';
import type { Snapshot } from '@studio/image-search/shared/model/snapshot.ts';
import { Button } from '@studio/ui/shared/ui/button/button.ts';
import { LoadingRegion } from '@studio/ui/shared/ui/loading/loading.ts';
import { Array, Function, Match, Option, pipe, Predicate, Struct } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import type { SearchSnapshots } from '#src/features/snapshots/client/snapshot-queries.ts';
import { coverageOf } from '#src/features/snapshots/model/snapshot-scan.ts';
import { withoutRejected } from '#src/features/snapshots/model/snapshot-visible.ts';
import { SnapshotCoverage } from '#src/features/snapshots/ui/snapshot-coverage/snapshot-coverage.ts';
import { SnapshotGrid } from '#src/features/snapshots/ui/snapshot-grid/snapshot-grid.ts';
import { type CallFailure, callFailureMessage, causeFailureMessage } from '#src/shared/model/call-failure.ts';
import type { SnapshotQuery } from '#src/shared/model/snapshot-query.ts';

import styles from '#src/features/snapshots/ui/snapshot-gallery/snapshot-gallery.module.css';

/**
 * The gallery's search as the page's query holds it.
 */
export type GalleryResult = AsyncResult.AsyncResult<Component.InfiniteData<typeof SearchSnapshots>, CallFailure>;

/**
 * The gallery's pages as the query holds them once it has any.
 */
type GalleryData = Component.InfiniteData<typeof SearchSnapshots>;

/**
 * The states of the gallery's next page in which pressing for more loads it: there is one, or the last try failed.
 */
const isLoadableMore = Predicate.or(Predicate.isTagged('Available'), Predicate.isTagged('Failed'));

/**
 * Whether the gallery's search has a next page that nothing loads yet.
 */
export const hasMoreToLoad = (result: GalleryResult) => {
  return pipe(
    AsyncResult.value(result),
    Option.exists((data) => {
      return isLoadableMore(data.more);
    }),
  );
};

/**
 * Whether the gallery's last page stalled: it took nothing, since a provider that the page's cursor needs was unavailable
 * or rate-limited, so the search ends there until it is tried again.
 */
export const isStalled = (result: GalleryResult) => {
  return pipe(
    AsyncResult.value(result),
    Option.exists((data) => {
      return coverageOf(data.pages).isStalled;
    }),
  );
};

/**
 * What a press for more of the search asks of the page's context `$`: its Model, which a press that asks for nothing leaves,
 * and the steps that load the next page and restart the search from its first page.
 */
interface MoreAsks<Model, Step> {
  readonly loadMore: (name: 'snapshots') => Step;
  readonly model: Model;
  readonly reset: (name: 'snapshots') => Step;
}

/**
 * What a press for more of the search does: a search whose last page stalled starts again from its first page, since the
 * stalled page carries a cursor it already used; a search with a next page loads it; any other press changes nothing.
 */
export const askedForMore = <Model, Step>(search: GalleryResult, ask: MoreAsks<Model, Step>): Model | Step => {
  if (isStalled(search)) {
    return ask.reset('snapshots');
  }

  if (hasMoreToLoad(search)) {
    return ask.loadMore('snapshots');
  }

  return ask.model;
};

/**
 * The snapshots the gallery's pages hold so far, in the order they are shown; none while it has no page.
 */
export const galleryItems = (result: GalleryResult): readonly Snapshot[] => {
  return Option.match(AsyncResult.value(result), {
    onNone: Function.constant([]),
    onSome: (data) => {
      return data.items;
    },
  });
};

/**
 * Options of {@link SnapshotGallery}: the messages a press on a snapshot and on its Copy ID button send (`onOpen`, `onCopyId`), its F and R keys (`onFavorite`, `onReject`), the message that asks for the next page (`onRequestMore`), and the address's
 * query and the search as the page's query holds it, as its `props`.
 */
export interface SnapshotGalleryOptions<Msg> {
  readonly onCopyId: (id: SnapshotId) => Msg;
  readonly onFavorite: (id: SnapshotId) => Msg;
  readonly onOpen: (id: SnapshotId) => Msg;
  readonly onReject: (id: SnapshotId) => Msg;
  readonly onRequestMore: Msg;
  readonly props: {
    readonly favoriteIds: readonly SnapshotId[];
    readonly query: SnapshotQuery;
    readonly rejectedIds: readonly SnapshotId[];
    readonly result: GalleryResult;
  };
}

/**
 * Options of the gallery's parts once the search has pages: the message that asks for more and the pages.
 */
interface SnapshotGalleryPartOptions<Msg> {
  readonly onCopyId: (id: SnapshotId) => Msg;
  readonly onFavorite: (id: SnapshotId) => Msg;
  readonly onOpen: (id: SnapshotId) => Msg;
  readonly onReject: (id: SnapshotId) => Msg;
  readonly onRequestMore: Msg;
  readonly props: GalleryData & {
    readonly favoriteIds: readonly SnapshotId[];
    readonly query: SnapshotQuery;
    readonly rejectedIds: readonly SnapshotId[];
  };
}

/**
 * Options of {@link SnapshotGalleryMoreButton}: the message it sends, and its label as its `props`.
 */
interface SnapshotGalleryMoreButtonOptions<Msg> {
  readonly onRequestMore: Msg;
  readonly props: {
    readonly label: string;
  };
}

/**
 * The label of the control that loads the next page.
 */
const SHOW_MORE = {
  label: 'Show more',
};

/**
 * The label of the control that loads the next page again after it failed.
 */
const RETRY = {
  label: 'Try again',
};

/**
 * A control that asks for the next page.
 */
const SnapshotGalleryMoreButton = <Msg>(h: Html.H<Msg>, options: SnapshotGalleryMoreButtonOptions<Msg>) => {
  return Button(h, {
    onPress: options.onRequestMore,
    props: {
      variant: 'secondary',
    },
  }).children(options.props.label);
};

/**
 * What closes a gallery whose search has no next page: a notice that a provider did not answer, with a control to ask the
 * search again, when its last page stalled, or the end of the gallery.
 */
const SnapshotGalleryEnd = <Msg>(h: Html.H<Msg>, options: SnapshotGalleryPartOptions<Msg>) => {
  if (coverageOf(options.props.pages).isStalled) {
    return [
      h.p.attr('role', 'status').children('Nothing more could be loaded now: a provider did not answer.'),
      SnapshotGalleryMoreButton(h, {
        onRequestMore: options.onRequestMore,
        props: RETRY,
      }),
    ];
  }

  return [h.p.children('That is every snapshot for this search.')];
};

/**
 * What follows the rows: a control that loads the next page while there is one, a notice while it loads or once it
 * failed, with a control to try again, a notice that a provider did not answer, with a control to try again, or the end of
 * the gallery.
 */
const SnapshotGalleryMore = <Msg>(h: Html.H<Msg>, options: SnapshotGalleryPartOptions<Msg>) => {
  return Match.value(options.props.more).pipe(
    Match.tagsExhaustive({
      Available: () => {
        return [
          SnapshotGalleryMoreButton(h, {
            onRequestMore: options.onRequestMore,
            props: SHOW_MORE,
          }),
        ];
      },
      End: () => {
        return SnapshotGalleryEnd(h, options);
      },
      Failed: ({ error }) => {
        return [
          h.p.attr('role', 'alert').children(callFailureMessage(error)),
          SnapshotGalleryMoreButton(h, {
            onRequestMore: options.onRequestMore,
            props: RETRY,
          }),
        ];
      },
      Loading: () => {
        return [h.p.children('Loading more snapshots…')];
      },
    }),
  );
};

/**
 * The gallery once the search has pages: its rows, then what its search scanned and what follows; when no snapshot of
 * the pages passed the filters, why and how to widen the search, with what follows, so a later page can still load.
 */
const SnapshotGalleryRows = <Msg>(h: Html.H<Msg>, options: SnapshotGalleryPartOptions<Msg>) => {
  const isEmpty = Array.isReadonlyArrayEmpty(options.props.items);

  const coverage = SnapshotCoverage(h, {
    props: {
      coverage: coverageOf(options.props.pages),
      isEmpty,
      query: options.props.query,
    },
  });

  const following = h.div.class(styles.more).children(coverage, ...SnapshotGalleryMore(h, options));

  if (isEmpty) {
    return h.div.children(following);
  }

  return h.div.class(styles.gallery).children(
    SnapshotGrid(h, {
      onCopyId: options.onCopyId,
      onFavorite: options.onFavorite,
      onOpen: options.onOpen,
      onReject: options.onReject,
      onRequestMore: options.onRequestMore,
      props: {
        favoriteIds: options.props.favoriteIds,
        items: withoutRejected(options.props.items, options.props.rejectedIds),
      },
    }),
    following,
  );
};

/**
 * The Snapshot Finder's gallery, laid out in the width its page gives it: a loading region while the first page
 * loads, the failure's message as an alert when it failed, and otherwise the snapshots in justified rows, which ask for the next page as the page scrolls to their
 * end or as "Show more" is pressed.
 */
export const SnapshotGallery = <Msg>(h: Html.H<Msg>, options: SnapshotGalleryOptions<Msg>) => {
  const { result } = options.props;

  if (AsyncResult.isFailure(result) && result.pipe(AsyncResult.value, Option.isNone)) {
    return h.p.attr('role', 'alert').class(styles.failure).children(causeFailureMessage(result.cause));
  }

  return LoadingRegion(h, {
    props: {
      isLoading: !AsyncResult.isSuccess(result),
      label: 'Loading snapshots',
    },
    view: [
      ...result.pipe(
        AsyncResult.value,
        Option.map((data) => {
          return SnapshotGalleryRows(h, {
            onCopyId: options.onCopyId,
            onFavorite: options.onFavorite,
            onOpen: options.onOpen,
            onReject: options.onReject,
            onRequestMore: options.onRequestMore,
            props: Struct.assign(data, Struct.pick(options.props, ['favoriteIds', 'query', 'rejectedIds'])),
          });
        }),
        Option.toArray,
      ),
    ],
  });
};
