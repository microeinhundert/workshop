import type { Handle } from 'remix/component';

import { deletionDescription, type DeletionTarget, deletionTitle } from '@/features/generations/model/deletion-target';
import { DeleteDialogActions } from '@/features/generations/ui/delete-dialog-actions';
import type { DeletionProgress } from '@/features/generations/ui/deletion-programs';
import { classNames } from '@/shared/ui/class-names';
import type { ComponentProgram } from '@/shared/ui/component-programs';
import { Eyebrow } from '@/shared/ui/eyebrow';

import styles from '@/features/generations/ui/delete-dialog-content.module.css';

/**
 * Props of {@link DeleteDialogContent}: the target, the dialog's progress and the programs of its two choices.
 */
interface DeleteDialogContentProps {
  readonly onClose: ComponentProgram;
  readonly onConfirm: ComponentProgram;
  readonly progress: DeletionProgress;
  readonly target: DeletionTarget;
}

/**
 * The explanation, the failure of the last attempt and the keep and delete choices for the selected target.
 */
export const DeleteDialogContent = (handle: Handle<DeleteDialogContentProps>) => {
  return () => {
    const { progress, target } = handle.props;

    return (
      <>
        <span aria-hidden="true" class={styles.icon}>
          −
        </span>
        <Eyebrow class={styles.eyebrow} compact text="MANAGE GENERATION" />
        <h2 class={styles.title} id="delete-title">
          {deletionTitle(target)}
        </h2>
        <p class={styles.text} id="delete-description">
          {deletionDescription(target)}
        </p>
        <p class={classNames(styles.text, styles.error)} id="delete-error" role="alert">
          {progress.error}
        </p>
        <DeleteDialogActions busy={progress.busy} onClose={handle.props.onClose} onConfirm={handle.props.onConfirm} target={target} />
      </>
    );
  };
};
