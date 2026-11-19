import { Effect, Option } from 'effect';
import type { Handle } from 'remix/component';

import type { DeletionTarget } from '@/features/generations/model/deletion-target';
import { DeleteDialogContent } from '@/features/generations/ui/delete-dialog-content';
import { closeUnlessBusy, confirmDeletion, IDLE } from '@/features/generations/ui/deletion-programs';
import { useState } from '@/shared/ui/component-atoms';
import { type ComponentProgram, onEvent, preventDefault } from '@/shared/ui/component-programs';
import { modal } from '@/shared/ui/modal';

import styles from '@/features/generations/ui/delete-dialog.module.css';

/**
 * Props of the deletion dialog: the selected target, what to run once it is deleted, and how to close.
 */
interface DeleteDialogProps {
  readonly onClose: ComponentProgram;
  readonly onDeleted: (target: DeletionTarget) => ComponentProgram;
  readonly selected: Option.Option<DeletionTarget>;
}

/**
 * Confirms and performs the deletion of a generation or group, keeping the dialog open with the error when the
 * request fails. The dialog is modal while a target is selected; Escape closes it like the keep button.
 */
export const DeleteDialog = (handle: Handle<DeleteDialogProps>) => {
  const progress = useState(handle, IDLE);

  const close = Effect.suspend(() => {
    return closeUnlessBusy(progress.atom, handle.props.onClose);
  });

  const confirm = Effect.suspend(() => {
    return confirmDeletion(handle.props.selected, progress.atom, handle.props.onDeleted);
  });

  const escape = onEvent<HTMLDialogElement, 'cancel'>(handle, 'cancel', (event) => {
    return Effect.andThen(preventDefault(event), close);
  });

  return () => {
    const { selected } = handle.props;

    return (
      <dialog aria-describedby="delete-description" aria-labelledby="delete-title" class={styles.dialog} id="delete-dialog" mix={[modal(Option.isSome(selected)), escape]}>
        {Option.match(selected, {
          onNone: () => {
            return null;
          },
          onSome: (target) => {
            return <DeleteDialogContent onClose={close} onConfirm={confirm} progress={progress.read()} target={target} />;
          },
        })}
      </dialog>
    );
  };
};
