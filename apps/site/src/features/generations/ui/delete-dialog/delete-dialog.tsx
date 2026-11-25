import { TrashIcon } from '@studio/icons/trash.tsx';
import { Button } from '@studio/ui/components/button/button.tsx';
import { Eyebrow } from '@studio/ui/components/eyebrow/eyebrow.tsx';
import { classNames } from '@studio/ui/lib/class-names.ts';
import { type ComponentProgram, onEvent, preventDefault } from '@studio/ui/lib/component-programs.ts';
import { createModalContent, modal } from '@studio/ui/lib/modal.ts';
import { isBusy, type MutationProgress, progressFailure } from '@studio/ui/lib/mutation-progress.ts';
import { Effect, Function, Option } from 'effect';
import type { Handle } from 'remix/component';

import { deletionChoices, deletionDescription, deletionTitle } from '#src/features/generations/model/deletion-copy.ts';
import type { DeletionTarget } from '#src/features/generations/model/deletion-target.ts';

import styles from '#src/features/generations/ui/delete-dialog/delete-dialog.module.css';

/**
 * Props of {@link DeleteDialog}: the selected target, the deletion's progress and the programs of its two choices.
 */
interface DeleteDialogProps {
  readonly onClose: ComponentProgram;
  readonly onConfirm: ComponentProgram;
  readonly progress: MutationProgress;
  readonly selected: Option.Option<DeletionTarget>;
}

/**
 * Props of {@link DeleteDialogContent} and {@link DeleteDialogActions}: the target, the deletion's progress and the
 * programs of its two choices.
 */
interface DeleteDialogContentProps extends Omit<DeleteDialogProps, 'selected'> {
  readonly target: DeletionTarget;
}

/**
 * The keep and delete choices for the selected target; both are disabled while a deletion is in flight, and the
 * keep choice has focus when the dialog opens.
 */
const DeleteDialogActions = (handle: Handle<DeleteDialogContentProps>) => {
  const keep = onEvent(handle, 'click', () => {
    return handle.props.onClose;
  });

  const confirm = onEvent(handle, 'click', () => {
    return handle.props.onConfirm;
  });

  return () => {
    const { progress, target } = handle.props;
    const choices = deletionChoices(target);

    return (
      <div class={styles.actions}>
        <Button autofocus disabled={isBusy(progress)} id="cancel" mix={keep} type="button" variant="secondary">
          {choices.keep}
        </Button>
        <Button disabled={isBusy(progress)} id="confirm" mix={confirm} type="button" variant="danger">
          {choices.confirm}
        </Button>
      </div>
    );
  };
};

/**
 * The waste bin that marks a deletion, the explanation, the failure of the last attempt and the choices for the
 * selected target.
 */
const DeleteDialogContent = (handle: Handle<DeleteDialogContentProps>) => {
  return () => {
    const { progress, target } = handle.props;

    return (
      <>
        <span aria-hidden="true" class={styles.icon}>
          <TrashIcon />
        </span>
        <Eyebrow class={styles.eyebrow} compact text="MANAGE GENERATION" />
        <h2 class={styles.title} id="delete-title">
          {deletionTitle(target)}
        </h2>
        <p class={styles.text} id="delete-description">
          {deletionDescription(target)}
        </p>
        <p class={classNames(styles.text, styles.error)} id="delete-error" role="alert">
          {Option.getOrUndefined(progressFailure(progress))}
        </p>
        <DeleteDialogActions {...handle.props} />
      </>
    );
  };
};

/**
 * The confirmation dialog of a deletion, modal while a target is selected and still showing it while it closes; Escape
 * closes it like the keep choice.
 */
export const DeleteDialog = (handle: Handle<DeleteDialogProps>) => {
  const escape = onEvent<HTMLDialogElement, 'cancel'>(handle, 'cancel', (event) => {
    return Effect.andThen(preventDefault(event), handle.props.onClose);
  });

  const shown = createModalContent<DeletionTarget>();

  return () => {
    const { onClose, onConfirm, progress, selected } = handle.props;

    return (
      <dialog aria-describedby="delete-description" aria-labelledby="delete-title" class={styles.dialog} id="delete-dialog" mix={[modal(Option.isSome(selected)), escape]}>
        {Option.match(shown(selected), {
          onNone: Function.constNull,
          onSome: (target) => {
            return <DeleteDialogContent onClose={onClose} onConfirm={onConfirm} progress={progress} target={target} />;
          },
        })}
      </dialog>
    );
  };
};
