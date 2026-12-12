import type { Html } from '@effect/ui/html';
import { GroupsIcon } from '@microeinhundert/studio-icons/shared/ui/groups.ts';
import { ButtonControl } from '@microeinhundert/studio-ui/shared/ui/button/button.ts';
import { FORM_FIELD_CONTROL, FormField } from '@microeinhundert/studio-ui/shared/ui/form-field/form-field.ts';
import { FormControl } from '@microeinhundert/studio-ui/shared/ui/form/form.ts';

import { MAX_COLLECTION_NAME_LENGTH } from '#src/features/snapshots/model/snapshot-collections.ts';
import { SnapshotCollectionToolsMessage } from '#src/features/snapshots/ui/snapshot-collection-tools/snapshot-collection-tools-messages.ts';
import { StudioRoute } from '#src/shared/model/routes/studio-route.ts';

import styles from '#src/features/snapshots/ui/snapshot-collection-tools/snapshot-collection-tools.module.css';

/**
 * Options of {@link SnapshotCollectionToolsRename}.
 */
export interface SnapshotCollectionToolsRenameOptions {
  /**
   * The name the collection has, which keys the form, and the name typed.
   */
  readonly props: {
    readonly key: string;
    readonly name: string;
  };
}

/**
 * The text box of the collection's name, which sends what is typed.
 */
const SnapshotCollectionToolsName = (h: Html.H<typeof SnapshotCollectionToolsMessage.Type>, options: SnapshotCollectionToolsRenameOptions) => {
  return FormField(h, {
    control: (field) => {
      return field
        .control(h.input)
        .attrs({
          autocomplete: 'off',
          maxlength: `${MAX_COLLECTION_NAME_LENGTH}`,
          name: 'name',
        })
        .value(options.props.name)
        .class(FORM_FIELD_CONTROL)
        .on('input', ({ value }) => {
          return SnapshotCollectionToolsMessage.UpdatedName({
            name: value,
          });
        });
    },
    icon: GroupsIcon(h),
    key: 'name',
    props: {
      label: 'Name',
    },
  });
};

/**
 * The form that renames the collection: its name in a text box and the button that submits it. The form is keyed by the
 * name the collection has, so a rename that was saved shows the name it saved.
 */
export const SnapshotCollectionToolsRename = (h: Html.H<typeof SnapshotCollectionToolsMessage.Type>, options: SnapshotCollectionToolsRenameOptions) => {
  return FormControl(h, {
    key: options.props.key,
    onSubmit: () => {
      return SnapshotCollectionToolsMessage.SubmittedName();
    },
    view: (form) => {
      return form
        .root(h.form)
        .attrs({
          action: StudioRoute.print(StudioRoute.SnapshotCollections()),
          'aria-label': 'Rename collection',
          method: 'get',
        })
        .class(styles.rename)
        .children(
          SnapshotCollectionToolsName(h, options),
          ButtonControl(h, {
            props: {
              type: 'submit',
              variant: 'secondary',
            },
          })
            .class(styles.save)
            .children('Rename'),
        );
    },
  });
};
