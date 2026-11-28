import { Button } from '@studio/ui/components/button/button.tsx';
import { Spinner } from '@studio/ui/components/spinner/spinner.tsx';
import { type ComponentProgram, onEvent, preventDefault } from '@studio/ui/lib/component-programs.ts';
import { createModalContent, modal } from '@studio/ui/lib/modal.ts';
import { isBusy, type MutationProgress, progressFailure } from '@studio/ui/lib/mutation-progress.ts';
import { Effect, Function, Option } from 'effect';
import type { Handle } from 'remix/component';

import { additionChoices, additionCount, additionDescription, type AdditionDraft, additionTitle, countProblem } from '#src/features/generations/model/group-addition.ts';
import { GroupAdditionCount } from '#src/features/generations/ui/group-addition-count/group-addition-count.remix.tsx';

import styles from '#src/features/generations/ui/group-addition-dialog/group-addition-dialog.module.css';

/**
 * Props of {@link GroupAdditionDialog}: the addition it prepares while it is open, the addition's progress, and the
 * programs that close it, confirm the addition, enter a count and step the count up or down.
 */
interface GroupAdditionDialogProps {
  readonly onClose: ComponentProgram;
  readonly onConfirm: ComponentProgram;
  readonly onEnter: (entry: string) => ComponentProgram;
  readonly onStep: (step: -1 | 1) => ComponentProgram;
  readonly prepared: Option.Option<AdditionDraft>;
  readonly progress: MutationProgress;
}

/**
 * Props of {@link GroupAdditionDialogContent} and {@link GroupAdditionDialogActions}: the addition being prepared,
 * its progress and the dialog's programs.
 */
interface GroupAdditionDialogContentProps extends Omit<GroupAdditionDialogProps, 'prepared'> {
  readonly draft: AdditionDraft;
}

/**
 * The cancel and confirm choices of an addition. The confirmation names the number of paid images it submits, is
 * off while the count is outside the request limit and reads that it is submitting while it does; both are off while
 * the addition is submitted, and cancel has focus when the dialog opens.
 */
const GroupAdditionDialogActions = (handle: Handle<GroupAdditionDialogContentProps>) => {
  const keep = onEvent(handle, 'click', () => {
    return handle.props.onClose;
  });

  const confirm = onEvent(handle, 'click', () => {
    return handle.props.onConfirm;
  });

  return () => {
    const { draft, progress } = handle.props;
    const count = additionCount(draft.entry);
    const choices = additionChoices(count, isBusy(progress));

    return (
      <div class={styles.actions}>
        <Button autofocus disabled={isBusy(progress)} id="addition-cancel" mix={keep} type="button" variant="secondary">
          {choices.keep}
        </Button>
        <Button disabled={isBusy(progress) || Option.isNone(count)} id="addition-confirm" mix={confirm} type="button" variant="primary">
          {isBusy(progress) && <Spinner />}
          {choices.confirm}
        </Button>
      </div>
    );
  };
};

/**
 * What the dialog shows of an addition: the question naming the count, the count field, the number of paid images
 * confirming submits, why the count is refused or the last attempt failed, and the choices.
 */
const GroupAdditionDialogContent = (handle: Handle<GroupAdditionDialogContentProps>) => {
  return () => {
    const { draft, onEnter, onStep, progress } = handle.props;
    const count = additionCount(draft.entry);

    return (
      <>
        <h2 class={styles.title} id="addition-title">
          {additionTitle(count)}
        </h2>
        <GroupAdditionCount entry={draft.entry} isLocked={draft.isSubmitted || isBusy(progress)} onEnter={onEnter} onStep={onStep} />
        <p class={styles.text} id="addition-description">
          {additionDescription(count)}
        </p>
        <p class={styles.error} id="addition-error" role="alert">
          {Option.getOrUndefined(Option.orElse(progressFailure(progress), Function.constant(countProblem(draft.entry))))}
        </p>
        <GroupAdditionDialogActions {...handle.props} />
      </>
    );
  };
};

/**
 * The dialog that prepares an addition, modal while one is prepared and still showing it while it closes: it chooses
 * how many images to add and states how many paid images that submits before anything is submitted; Escape closes it
 * like cancel.
 */
export const GroupAdditionDialog = (handle: Handle<GroupAdditionDialogProps>) => {
  const escape = onEvent<HTMLDialogElement, 'cancel'>(handle, 'cancel', (event) => {
    return Effect.andThen(preventDefault(event), handle.props.onClose);
  });

  const shown = createModalContent<AdditionDraft>();

  return () => {
    const { prepared, ...programs } = handle.props;

    return (
      <dialog aria-describedby="addition-description" aria-labelledby="addition-title" class={styles.dialog} id="addition-dialog" mix={[modal(Option.isSome(prepared)), escape]}>
        {Option.match(shown(prepared), {
          onNone: Function.constNull,
          onSome: (draft) => {
            return <GroupAdditionDialogContent draft={draft} {...programs} />;
          },
        })}
      </dialog>
    );
  };
};
