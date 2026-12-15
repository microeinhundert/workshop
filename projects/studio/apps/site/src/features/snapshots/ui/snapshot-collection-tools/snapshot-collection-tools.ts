import { Html } from '@effect/ui/html';
import { Function, Option } from 'effect';

import { SnapshotCollectionChoiceSchema } from '#src/features/snapshots/client/snapshot-collection-saves.ts';
import { SnapshotCollectionToolsDeletion } from '#src/features/snapshots/ui/snapshot-collection-tools/snapshot-collection-tools-deletion.ts';
import { SnapshotCollectionToolsEvents, SnapshotCollectionToolsMessage, SnapshotCollectionToolsModel, SnapshotCollectionToolsProps } from '#src/features/snapshots/ui/snapshot-collection-tools/snapshot-collection-tools-messages.ts';
import { SnapshotCollectionToolsRename } from '#src/features/snapshots/ui/snapshot-collection-tools/snapshot-collection-tools-rename.ts';
import { CLOSED, declined, isConfirmable, isOpen } from '#src/shared/model/confirmation.ts';
import { askedFor, confirmationTarget } from '#src/shared/model/targeted-confirmation.ts';

import styles from '#src/features/snapshots/ui/snapshot-collection-tools/snapshot-collection-tools.module.css';

/**
 * The tools of the collection a collection page shows: a form that renames it, and a button that deletes it after a
 * dialog asks. The dialog (`#delete-collection-dialog`) keeps the collection with Keep, Escape or a press outside, and
 * confirms with "Delete collection", which closes it and asks once however often it is pressed; the save of the rename
 * and the deletion is the page's, which the tools ask for (`RequestedCollection`), so it outlives the dialog. A
 * restored page shows the dialog closed.
 */
export const SnapshotCollectionTools = Html.component({
  events: SnapshotCollectionToolsEvents,
  message: SnapshotCollectionToolsMessage,
  model: SnapshotCollectionToolsModel,
  name: 'SnapshotCollectionTools',
  props: SnapshotCollectionToolsProps,
  restore: (model) => {
    return {
      ...model,
      deletion: CLOSED,
    };
  },
}).make({
  init: () => {
    return {
      deletion: CLOSED,
      name: Option.none(),
    };
  },
  update: {
    ClickedConfirmDelete: ($) => {
      if (!isConfirmable($.model.deletion)) {
        return $.model;
      }

      return Option.match(confirmationTarget($.model.deletion), {
        onNone: Function.constant($.model),
        onSome: (id) => {
          return $.evolve({
            deletion: CLOSED,
          }).emit(
            SnapshotCollectionToolsEvents.RequestedCollection({
              change: SnapshotCollectionChoiceSchema.cases.Delete.make({
                id,
              }),
            }),
          );
        },
      });
    },
    ClickedDelete: ($) => {
      return $.evolve({
        deletion: askedFor($.props.collection.id),
      });
    },
    KeptCollection: ($) => {
      return $.evolve({
        deletion: declined,
      });
    },
    SubmittedName: ($) => {
      return $.emit(
        SnapshotCollectionToolsEvents.RequestedCollection({
          change: SnapshotCollectionChoiceSchema.cases.Rename.make({
            id: $.props.collection.id,
            name: Option.getOrElse($.model.name, Function.constant($.props.collection.name)),
          }),
        }),
      );
    },
    UpdatedName: ($, { name }) => {
      return $.evolve({
        name: Option.some(name),
      });
    },
  },
  view: (h, model) => {
    return h.div.class(styles.tools).children(
      SnapshotCollectionToolsRename(h, {
        props: {
          key: h.props.collection.name,
          name: Option.getOrElse(model.name, Function.constant(h.props.collection.name)),
        },
      }),
      ...SnapshotCollectionToolsDeletion(h, {
        props: {
          collection: h.props.collection,
          isOpen: isOpen(model.deletion),
        },
      }),
    );
  },
});
