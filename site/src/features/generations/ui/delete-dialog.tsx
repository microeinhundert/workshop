import { Effect, Function, Option } from 'effect';
import type { Handle } from 'remix/component';

import { deletionChoices, deletionDescription, type DeletionTarget, deletionTitle } from '@/features/generations/model/deletion-target';
import { Button } from '@/shared/ui/button';
import { classNames } from '@/shared/ui/class-names';
import { type ComponentProgram, onEvent, preventDefault } from '@/shared/ui/component-programs';
import { Eyebrow } from '@/shared/ui/eyebrow';
import { modal } from '@/shared/ui/modal';
import type { MutationProgress } from '@/shared/ui/tracked-mutation';

import content from '@/features/generations/ui/delete-dialog-content.module.css';
import styles from '@/features/generations/ui/delete-dialog.module.css';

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
export const DeleteDialogActions = (handle: Handle<DeleteDialogContentProps>) => {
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
      <div class={content.actions}>
        <Button autofocus disabled={progress.busy} id="cancel" mix={keep} type="button" variant="secondary">
          {choices.keep}
        </Button>
        <Button disabled={progress.busy} id="confirm" mix={confirm} type="button" variant="danger">
          {choices.confirm}
        </Button>
      </div>
    );
  };
};

/**
 * The explanation, the failure of the last attempt and the choices for the selected target.
 */
export const DeleteDialogContent = (handle: Handle<DeleteDialogContentProps>) => {
  return () => {
    const { progress, target } = handle.props;

    return (
      <>
        <span aria-hidden="true" class={content.icon}>
          −
        </span>
        <Eyebrow class={content.eyebrow} compact text="MANAGE GENERATION" />
        <h2 class={content.title} id="delete-title">
          {deletionTitle(target)}
        </h2>
        <p class={content.text} id="delete-description">
          {deletionDescription(target)}
        </p>
        <p class={classNames(content.text, content.error)} id="delete-error" role="alert">
          {Option.getOrUndefined(progress.failure)}
        </p>
        <DeleteDialogActions {...handle.props} />
      </>
    );
  };
};

/**
 * The confirmation dialog of a deletion, modal while a target is selected; Escape closes it like the keep choice.
 */
export const DeleteDialog = (handle: Handle<DeleteDialogProps>) => {
  const escape = onEvent<HTMLDialogElement, 'cancel'>(handle, 'cancel', (event) => {
    return Effect.andThen(preventDefault(event), handle.props.onClose);
  });

  return () => {
    const { onClose, onConfirm, progress, selected } = handle.props;

    return (
      <dialog aria-describedby="delete-description" aria-labelledby="delete-title" class={styles.dialog} id="delete-dialog" mix={[modal(Option.isSome(selected)), escape]}>
        {Option.match(selected, {
          onNone: Function.constNull,
          onSome: (target) => {
            return <DeleteDialogContent onClose={onClose} onConfirm={onConfirm} progress={progress} target={target} />;
          },
        })}
      </dialog>
    );
  };
};
