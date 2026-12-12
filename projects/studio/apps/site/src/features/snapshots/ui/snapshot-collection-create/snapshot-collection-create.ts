import { Command } from '@effect/ui';
import { Html } from '@effect/ui/html';
import { GroupsIcon } from '@microeinhundert/studio-icons/shared/ui/groups.ts';
import { ButtonControl } from '@microeinhundert/studio-ui/shared/ui/button/button.ts';
import { FORM_FIELD_CONTROL, FormField } from '@microeinhundert/studio-ui/shared/ui/form-field/form-field.ts';
import { FormControl } from '@microeinhundert/studio-ui/shared/ui/form/form.ts';
import { Effect, Function, Option, Record, Schema } from 'effect';

import { SnapshotCollectionChoiceSchema } from '#src/features/snapshots/client/snapshot-collection-saves.ts';
import { MAX_COLLECTION_NAME_LENGTH } from '#src/features/snapshots/model/snapshot-collections.ts';
import { SnapshotCollectionCreateEvents, SnapshotCollectionCreateMessage, SnapshotCollectionCreateModel, SnapshotCollectionCreateProps } from '#src/features/snapshots/ui/snapshot-collection-create/snapshot-collection-create-messages.ts';
import { heldIdFor, restoredCreateModel } from '#src/features/snapshots/ui/snapshot-collection-create/snapshot-collection-create-state.ts';
import { SnapshotCollectionIdSchema } from '#src/shared/model/identifiers.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';
import { freshId } from '#src/shared/ui/request-intent.ts';

import styles from '#src/features/snapshots/ui/snapshot-collection-create/snapshot-collection-create.module.css';

/**
 * Mints the id of the collection a person makes from the platform's Web Crypto ({@link freshId}), with the name they
 * submitted.
 */
export const MintCollectionId = Command.make(
  '@microeinhundert/studio-site/features/snapshots/ui/snapshot-collection-create/snapshot-collection-create/MintCollectionId',
  {
    args: {
      name: Schema.String,
    },
    mode: 'queue',
  },
  ({ name }) => {
    return Effect.map(freshId(SnapshotCollectionIdSchema), (id) => {
      return SnapshotCollectionCreateMessage.CompletedMintCollectionId({
        id,
        name,
      });
    });
  },
);

/**
 * The request to make the collection of an id under a name.
 */
const requestToMake = (id: typeof SnapshotCollectionIdSchema.Type, name: string) => {
  return SnapshotCollectionCreateEvents.RequestedCollection({
    change: SnapshotCollectionChoiceSchema.cases.Create.make({
      id,
      name,
    }),
  });
};

/**
 * The text box of the name of a new collection.
 */
const SnapshotCollectionCreateName = <Msg>(h: Html.H<Msg>) => {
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
    icon: GroupsIcon(h),
    key: 'name',
    props: {
      label: 'New collection',
    },
  });
};

/**
 * The form that makes a collection. The id of the collection is minted once per intent: when the person first submits a
 * name, and again only for another name. Every other submit, as after a failed save or a save whose answer was lost,
 * asks for that same collection, so a save that is tried again makes one collection; a submit while the id is being
 * minted does nothing. The page saves it (`RequestedCollection`) and keys the form by the collection it last saw made,
 * so the next one starts empty with nothing held.
 */
export const SnapshotCollectionCreate = Html.component({
  events: SnapshotCollectionCreateEvents,
  message: SnapshotCollectionCreateMessage,
  model: SnapshotCollectionCreateModel,
  name: 'SnapshotCollectionCreate',
  props: SnapshotCollectionCreateProps,
  restore: restoredCreateModel,
}).make({
  init: Function.constant({
    held: Option.none(),
    minting: false,
  }),
  update: {
    CompletedMintCollectionId: ($, { id, name }) => {
      if (!$.model.minting) {
        return $.model;
      }

      return $.evolve({
        held: Option.some({
          id,
          name,
        }),
        minting: false,
      }).emit(requestToMake(id, name));
    },
    SubmittedName: ($, { name }) => {
      if ($.model.minting) {
        return $.model;
      }

      return Option.match(heldIdFor($.model.held, name), {
        onNone: () => {
          return $.evolve({
            minting: true,
          }).run(
            MintCollectionId.make({
              name,
            }),
          );
        },
        onSome: (id) => {
          return $.emit(requestToMake(id, name));
        },
      });
    },
  },
  view: (h) => {
    return FormControl(h, {
      onSubmit: ({ fields }) => {
        return SnapshotCollectionCreateMessage.SubmittedName({
          name: Option.getOrElse(Record.get(fields, 'name'), Function.constant('')),
        });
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
            SnapshotCollectionCreateName(h),
            ButtonControl(h, {
              props: {
                type: 'submit',
                variant: 'primary',
              },
            }).children('Make collection'),
          );
      },
    });
  },
});
