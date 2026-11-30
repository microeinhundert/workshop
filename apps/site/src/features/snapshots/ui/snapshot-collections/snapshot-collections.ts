import type { Html } from '@effect/ui/html';
import { Button } from '@studio/ui/shared/ui/button/button.ts';
import { FORM_FIELD_CONTROL, FormField } from '@studio/ui/shared/ui/form-field/form-field.ts';
import { Form } from '@studio/ui/shared/ui/form/form.ts';
import { LoadingRegion } from '@studio/ui/shared/ui/loading/loading.ts';
import { Array, Function, Option, Record } from 'effect';
import { AsyncResult } from 'effect/reactivity';

import type { ListSnapshotCollections } from '#src/features/snapshots/client/snapshot-collection-queries.ts';
import { MAX_COLLECTION_NAME_LENGTH, type SnapshotCollection } from '#src/features/snapshots/model/snapshot-collections.ts';
import { type CallFailure, causeFailureMessage } from '#src/shared/model/call-failure.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

import styles from '#src/features/snapshots/ui/snapshot-collections/snapshot-collections.module.css';

/**
 * The collections as their query answers.
 */
type CollectionsResult = AsyncResult.AsyncResult<typeof ListSnapshotCollections.success.Type, CallFailure>;

/**
 * Options of {@link SnapshotCollections}: the message a submit of the name of a new collection sends (`onCreate`), and
 * the collections as their query holds them, as its `props`.
 */
export interface SnapshotCollectionsOptions<Msg> {
  readonly onCreate: (name: string) => Msg;
  readonly props: {
    readonly result: CollectionsResult;
  };
}

/**
 * Options of {@link SnapshotCollectionsRows}: the message a submit sends (`onCreate`), and the collections that are
 * listed, as its `props`.
 */
interface SnapshotCollectionsRowsOptions<Msg> {
  readonly onCreate: (name: string) => Msg;
  readonly props: {
    readonly collections: readonly SnapshotCollection[];
  };
}

/**
 * Options of {@link SnapshotCollectionsItem}: the collection, as its `props`.
 */
interface SnapshotCollectionsItemOptions {
  readonly props: SnapshotCollection;
}

/**
 * What the list says while there is no collection.
 */
const EMPTY = 'No collections yet. Name one above, then add snapshots to it from a snapshot’s details.';

/**
 * The text of the name field of a submitted form, empty when it is not there.
 */
const nameOf = (fields: { readonly [key: string]: string }) => {
  return Option.getOrElse(Record.get(fields, 'name'), Function.constant(''));
};

/**
 * The text box of the name of a new collection.
 */
const SnapshotCollectionsName = <Msg>(h: Html.H<Msg>) => {
  return FormField(h, {
    control: (field) => {
      return field
        .control(h.input)
        .attrs({
          autocomplete: 'off',
          maxlength: `${MAX_COLLECTION_NAME_LENGTH}`,
          name: 'name',
          placeholder: 'Summer streets',
        })
        .class(FORM_FIELD_CONTROL);
    },
    key: 'name',
    props: {
      label: 'New collection',
    },
  });
};

/**
 * The form that makes a collection: a name and the button that submits it. It is keyed by how many collections there
 * are, so once the new one is listed the box is empty again.
 */
const SnapshotCollectionsCreate = <Msg>(h: Html.H<Msg>, options: SnapshotCollectionsRowsOptions<Msg>) => {
  return Form(h, {
    key: `create-${options.props.collections.length}`,
    onSubmit: ({ fields }) => {
      return options.onCreate(nameOf(fields));
    },
    view: (form) => {
      return form
        .root(h.form)
        .attrs({
          action: StudioRoute.print(StudioRoute.SnapshotCollections()),
          'aria-label': 'Make a collection',
          method: 'get',
        })
        .class(styles.create)
        .children(
          SnapshotCollectionsName(h),
          Button(h, {
            props: {
              type: 'submit',
              variant: 'secondary',
            },
          }).children('Make collection'),
        );
    },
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
      .children(h.span.children(name), h.span.class(styles.size).children(`${size} snapshots`)),
  );
};

/**
 * The collections as a list of links, or a note while there is none.
 */
const SnapshotCollectionsList = <Msg>(h: Html.H<Msg>, options: SnapshotCollectionsRowsOptions<Msg>) => {
  return Array.match(options.props.collections, {
    onEmpty: () => {
      return h.p.class(styles.empty).children(EMPTY);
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
    return h.p.attr('role', 'alert').class(styles.failure).children(causeFailureMessage(result.cause));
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
            onCreate: options.onCreate,
            props: {
              collections,
            },
          });
        },
      }),
    ),
  });
};
