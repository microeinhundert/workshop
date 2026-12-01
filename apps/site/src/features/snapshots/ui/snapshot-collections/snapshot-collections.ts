import type { Html } from '@effect/ui/html';
import { ChevronRightIcon } from '@studio/icons/shared/ui/chevron-right.ts';
import { GroupsIcon } from '@studio/icons/shared/ui/groups.ts';
import { LoadingRegion } from '@studio/ui/shared/ui/loading/loading.ts';
import { Array, Function, Option } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import type { ListSnapshotCollections } from '#src/features/snapshots/client/snapshot-collection-queries.ts';
import type { SnapshotCollectionChoice } from '#src/features/snapshots/client/snapshot-collection-saves.ts';
import type { SnapshotCollection } from '#src/features/snapshots/model/snapshot-collections.ts';
import { SnapshotCollectionCreate } from '#src/features/snapshots/ui/snapshot-collection-create/snapshot-collection-create.ts';
import { countedNoun } from '#src/shared/lib/counted-noun.ts';
import type { CallFailure } from '#src/shared/model/call-failure.ts';
import type { SnapshotCollectionId } from '#src/shared/model/identifiers.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { ListingEmptyState, type ListingEmptyStateProps } from '#src/shared/ui/listing-empty-state/listing-empty-state.ts';
import { PageFailureCause } from '#src/shared/ui/page-failure/page-failure-cause.ts';

import styles from '#src/features/snapshots/ui/snapshot-collections/snapshot-collections.module.css';

/**
 * The collections as their query answers.
 */
type CollectionsResult = AsyncResult.AsyncResult<typeof ListSnapshotCollections.success.Type, CallFailure>;

/**
 * Options of {@link SnapshotCollections}: the message a request to make a collection sends (`onRequest`), and
 * the collections as their query holds them, as its `props`.
 */
export interface SnapshotCollectionsOptions<Msg> {
  readonly onRequest: (change: SnapshotCollectionChoice) => Msg;
  readonly props: {
    readonly lastCreatedId: Option.Option<SnapshotCollectionId>;
    readonly result: CollectionsResult;
  };
}

/**
 * Options of {@link SnapshotCollectionsRows}: the message a request to make a collection sends (`onRequest`), and the collections that are
 * listed, as its `props`.
 */
interface SnapshotCollectionsRowsOptions<Msg> {
  readonly onRequest: (change: SnapshotCollectionChoice) => Msg;
  readonly props: {
    readonly collections: readonly SnapshotCollection[];
    readonly lastCreatedId: Option.Option<SnapshotCollectionId>;
  };
}

/**
 * Options of {@link SnapshotCollectionsItem}: the collection, as its `props`.
 */
interface SnapshotCollectionsItemOptions {
  readonly props: SnapshotCollection;
}

/**
 * What the placeholder says while there is no collection.
 */
const EMPTY_COPY: ListingEmptyStateProps = {
  isBelowContent: true,
  note: 'Name one above',
  text: 'Make a collection above, then add snapshots to it from a snapshot’s details.',
  title: 'No collections yet',
};

/**
 * The form that makes a collection, keyed by the collection the page last saw made, so the next one starts again with an
 * empty box and nothing held.
 */
const SnapshotCollectionsCreate = <Msg>(h: Html.H<Msg>, options: SnapshotCollectionsRowsOptions<Msg>) => {
  return SnapshotCollectionCreate(h, {
    key: `create-${Option.getOrElse(options.props.lastCreatedId, Function.constant('none'))}`,
    onEmit: {
      RequestedCollection: ({ change }) => {
        return options.onRequest(change);
      },
    },
    props: {},
  });
};

/**
 * One collection as a link to its page, with the number of snapshots in it.
 */
const SnapshotCollectionsItem = <Msg>(h: Html.H<Msg>, options: SnapshotCollectionsItemOptions) => {
  const { id, name, size } = options.props;

  const href = StudioRoute.print(
    StudioRoute.SnapshotCollection({
      params: {
        collectionId: id,
      },
    }),
  );

  return h.li.key(id).children(
    h.a
      .attr('href', href)
      .class(styles.item)
      .children(h.span.class(styles.itemText).children(h.span.class(styles.name).children(name), h.span.class(styles.size).children(countedNoun(size, 'snapshot'))), h.span.attr('aria-hidden', 'true').class(styles.chevron).children(ChevronRightIcon(h))),
  );
};

/**
 * The collections as a list of links, or a note while there is none.
 */
const SnapshotCollectionsList = <Msg>(h: Html.H<Msg>, options: SnapshotCollectionsRowsOptions<Msg>) => {
  return Array.match(options.props.collections, {
    onEmpty: () => {
      return ListingEmptyState(h, {
        icon: [GroupsIcon(h)],
        props: EMPTY_COPY,
      });
    },
    onNonEmpty: (items) => {
      return h.ul.class(styles.list).children(
        ...Array.map(items, (item) => {
          return SnapshotCollectionsItem(h, {
            props: item,
          });
        }),
      );
    },
  });
};

/**
 * The collections once they are read: the form that makes one above the list.
 */
const SnapshotCollectionsRows = <Msg>(h: Html.H<Msg>, options: SnapshotCollectionsRowsOptions<Msg>) => {
  return [h.div.class(styles.collections).children(SnapshotCollectionsCreate(h, options), SnapshotCollectionsList(h, options))];
};

/**
 * The person's collections: a loading region while they load, the failure's message as an alert when they could not be
 * read, and otherwise the form that makes a collection above the collections, each a link to its page.
 */
export const SnapshotCollections = <Msg>(h: Html.H<Msg>, options: SnapshotCollectionsOptions<Msg>) => {
  const { result } = options.props;

  if (AsyncResult.isFailure(result) && result.pipe(AsyncResult.value, Option.isNone)) {
    return PageFailureCause(h, {
      props: result,
    });
  }

  return LoadingRegion(h, {
    props: {
      isLoading: !AsyncResult.isSuccess(result),
      label: 'Loading collections',
    },
    view: result.pipe(
      AsyncResult.value,
      Option.match({
        onNone: Function.constant([]),
        onSome: ({ collections }) => {
          return SnapshotCollectionsRows(h, {
            onRequest: options.onRequest,
            props: {
              collections,
              lastCreatedId: options.props.lastCreatedId,
            },
          });
        },
      }),
    ),
  });
};
