import type { Handle } from 'remix/component';

import { deletionChoices, type DeletionTarget } from '@/features/generations/model/deletion-target';
import { Button } from '@/shared/ui/button';
import { type ComponentProgram, onEvent } from '@/shared/ui/component-programs';

import styles from '@/features/generations/ui/delete-dialog-actions.module.css';

/**
 * Props of {@link DeleteDialogActions}: the target, whether a deletion is in flight and the programs of the two
 * choices.
 */
interface DeleteDialogActionsProps {
  readonly busy: boolean;
  readonly onClose: ComponentProgram;
  readonly onConfirm: ComponentProgram;
  readonly target: DeletionTarget;
}

/**
 * The keep and delete choices; both are disabled while a deletion is in flight, and the keep choice has focus when
 * the dialog opens.
 */
export const DeleteDialogActions = (handle: Handle<DeleteDialogActionsProps>) => {
  const keep = onEvent(handle, 'click', () => {
    return handle.props.onClose;
  });

  const confirm = onEvent(handle, 'click', () => {
    return handle.props.onConfirm;
  });

  return () => {
    const { busy, target } = handle.props;
    const choices = deletionChoices(target);

    return (
      <div class={styles.actions}>
        <Button autofocus disabled={busy} id="cancel" mix={keep} type="button" variant="secondary">
          {choices.keep}
        </Button>
        <Button disabled={busy} id="confirm" mix={confirm} type="button" variant="danger">
          {choices.confirm}
        </Button>
      </div>
    );
  };
};
