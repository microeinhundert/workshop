import { type ComponentProgram, onEvent, onSubmit, preventDefault } from '@studio/ui/binding/component-programs.ts';
import { modal } from '@studio/ui/binding/modal.ts';
import { isBusy, type MutationProgress, progressFailure } from '@studio/ui/binding/mutation-progress.ts';
import { Button } from '@studio/ui/components/button/button.tsx';
import { Effect, Function, Option } from 'effect';
import type { Handle } from 'remix/component';

import { ADDITION_FORM_COPY, additionChoices, additionDescription, additionTitle } from '#src/features/generations/model/group-addition.ts';
import { type GroupAdditionProps, useGroupAddition } from '#src/features/generations/ui/use-group-addition.ts';

import styles from '#src/features/generations/ui/group-addition/group-addition.module.css';

/**
 * Props of {@link GroupAdditionDialog}: the count awaiting confirmation, the addition's progress and the programs of
 * its two choices.
 */
interface GroupAdditionDialogProps {
  readonly chosen: Option.Option<number>;
  readonly onClose: ComponentProgram;
  readonly onConfirm: ComponentProgram;
  readonly progress: MutationProgress;
}

/**
 * Props of {@link GroupAdditionDialogContent}: the count to confirm, the addition's progress and the programs of its
 * two choices.
 */
interface GroupAdditionDialogContentProps extends Omit<GroupAdditionDialogProps, 'chosen'> {
  readonly count: number;
}

/**
 * The cancel and confirm choices of an addition; both are disabled while the addition is submitted, and cancel has
 * focus when the dialog opens.
 */
export const GroupAdditionDialogActions = (handle: Handle<GroupAdditionDialogContentProps>) => {
  const keep = onEvent(handle, 'click', () => {
    return handle.props.onClose;
  });

  const confirm = onEvent(handle, 'click', () => {
    return handle.props.onConfirm;
  });

  return () => {
    const { count, progress } = handle.props;
    const choices = additionChoices(count);

    return (
      <div class={styles.actions}>
        <Button autofocus disabled={isBusy(progress)} id="addition-cancel" mix={keep} type="button" variant="secondary">
          {choices.keep}
        </Button>
        <Button disabled={isBusy(progress)} id="addition-confirm" mix={confirm} type="button" variant="primary">
          {choices.confirm}
        </Button>
      </div>
    );
  };
};

/**
 * The number of paid images the addition submits, why the last attempt failed, and the choices.
 */
export const GroupAdditionDialogContent = (handle: Handle<GroupAdditionDialogContentProps>) => {
  return () => {
    const { count, progress } = handle.props;

    return (
      <>
        <h2 class={styles.title} id="addition-title">
          {additionTitle(count)}
        </h2>
        <p class={styles.text} id="addition-description">
          {additionDescription(count)}
        </p>
        <p class={styles.error} id="addition-error" role="alert">
          {Option.getOrUndefined(progressFailure(progress))}
        </p>
        <GroupAdditionDialogActions {...handle.props} />
      </>
    );
  };
};

/**
 * The confirmation of an addition, modal while a count awaits confirmation; Escape closes it like cancel.
 */
export const GroupAdditionDialog = (handle: Handle<GroupAdditionDialogProps>) => {
  const escape = onEvent<HTMLDialogElement, 'cancel'>(handle, 'cancel', (event) => {
    return Effect.andThen(preventDefault(event), handle.props.onClose);
  });

  return () => {
    const { chosen, onClose, onConfirm, progress } = handle.props;

    return (
      <dialog aria-describedby="addition-description" aria-labelledby="addition-title" class={styles.dialog} id="addition-dialog" mix={[modal(Option.isSome(chosen)), escape]}>
        {Option.match(chosen, {
          onNone: Function.constNull,
          onSome: (count) => {
            return <GroupAdditionDialogContent count={count} onClose={onClose} onConfirm={onConfirm} progress={progress} />;
          },
        })}
      </dialog>
    );
  };
};

/**
 * The group page's addition: a form that chooses how many more images to add, and the dialog that states how many
 * paid images that submits; nothing is submitted before the dialog is confirmed.
 */
export const GroupAddition = (handle: Handle<GroupAdditionProps>) => {
  const addition = useGroupAddition(handle);
  const choose = onSubmit(handle, addition.choose);

  return () => {
    const progress = addition.progress();
    const chosen = addition.chosen();

    return (
      <>
        <form class={styles.form} id="addition-form" mix={choose}>
          <label class={styles.field}>
            <span class={styles.label}>{ADDITION_FORM_COPY.label}</span>
            <input class={styles.input} defaultValue="1" id="addition-count" max={ADDITION_FORM_COPY.max} min={1} name="count" required step={1} type="number" />
          </label>
          <Button disabled={isBusy(progress)} id="add-more" type="submit" variant="secondary">
            {ADDITION_FORM_COPY.action}
          </Button>
        </form>
        <p class={styles.error} id="addition-form-error" role="alert">
          {Option.getOrUndefined(Option.filter(progressFailure(progress), Function.constant(Option.isNone(chosen))))}
        </p>
        <GroupAdditionDialog chosen={chosen} onClose={addition.dismiss} onConfirm={addition.confirm} progress={progress} />
      </>
    );
  };
};
