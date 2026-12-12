import type { AlertDialogParts } from '@effect/ui-kit';
import type { Html } from '@effect/ui/html';
import { isBusy, type MutationProgress, progressFailure } from '@microeinhundert/studio-ui/shared/model/mutation-progress.ts';
import { ButtonControl } from '@microeinhundert/studio-ui/shared/ui/button/button.ts';
import { FormControl } from '@microeinhundert/studio-ui/shared/ui/form/form.ts';
import { Modal, ModalIdSchema, ModalPanel } from '@microeinhundert/studio-ui/shared/ui/modal/modal.ts';
import { Spinner } from '@microeinhundert/studio-ui/shared/ui/spinner/spinner.ts';
import { Option } from 'effect';

import { additionChoices, additionCount, additionDescription, additionTitle } from '#src/features/generations/model/group-addition.ts';
import { GroupAdditionCount } from '#src/features/generations/ui/group-addition-count/group-addition-count.ts';
import type { AdditionDraft } from '#src/features/generations/ui/group-addition/group-addition-messages.ts';
import { countField } from '#src/features/generations/ui/group-addition/group-addition-state.ts';

import styles from '#src/features/generations/ui/group-addition-dialog/group-addition-dialog.module.css';

/**
 * Props of {@link GroupAdditionDialog}: whether it is open, the addition it prepares, which it keeps while its close
 * plays out, and the progress of its submission.
 */
export interface GroupAdditionDialogProps {
  readonly draft: AdditionDraft;
  readonly open: boolean;
  readonly progress: MutationProgress;
}

/**
 * Options of {@link GroupAdditionDialog}: the messages it sends for a close (Cancel, Escape or a press outside), the
 * count as typed, leaving the count, a step of the count and a submit of its form (the confirm or Enter in the count).
 */
export interface GroupAdditionDialogOptions<Msg> {
  readonly onClose: Msg;
  readonly onEnter: (entry: string) => Msg;
  readonly onLeave: Msg;
  readonly onStep: (step: -1 | 1) => Msg;
  readonly onSubmit: Msg;
  readonly props: GroupAdditionDialogProps;
}

/**
 * Options of the dialog's parts: the dialog's, and the parts of the kit's `Dialog` they draw with.
 */
interface GroupAdditionDialogPartOptions<Msg> extends GroupAdditionDialogOptions<Msg> {
  readonly parts: AlertDialogParts;
}

/**
 * The spinner of the confirm button while the addition is submitted; nothing otherwise.
 */
const submittingSpinner = <Msg>(h: Html.H<Msg>, options: GroupAdditionDialogOptions<Msg>) => {
  if (!isBusy(options.props.progress)) {
    return [];
  }

  return [Spinner(h)];
};

/**
 * Cancel (`#addition-cancel`), which takes the focus as the dialog opens, and the confirm (`#addition-confirm`), which
 * submits the form; both are off while the addition is submitted.
 */
const GroupAdditionDialogActions = <Msg>(h: Html.H<Msg>, options: GroupAdditionDialogPartOptions<Msg>) => {
  const { draft, progress } = options.props;
  const count = additionCount(draft.form.values.count);
  const choices = additionChoices(count, isBusy(progress));

  return h.div.class(styles.actions).children(
    options.parts
      .initialFocus(
        ButtonControl(h, {
          onPress: options.onClose,
          props: {
            disabled: isBusy(progress),
            type: 'button',
            variant: 'secondary',
          },
        }),
      )
      .id('addition-cancel')
      .children(choices.keep),
    ButtonControl(h, {
      props: {
        disabled: isBusy(progress),
        type: 'submit',
        variant: 'primary',
      },
    })
      .id('addition-confirm')
      .children(...submittingSpinner(h, options), choices.confirm),
  );
};

/**
 * The dialog's content: the title that names the count, the count, what the addition submits, the failure of the
 * submission as an alert (`#addition-error`), and the actions.
 */
const GroupAdditionDialogContent = <Msg>(h: Html.H<Msg>, options: GroupAdditionDialogPartOptions<Msg>) => {
  const { parts: dialog } = options;
  const { draft, progress } = options.props;
  const count = additionCount(draft.form.values.count);

  return [
    dialog.title(h.h2.id('addition-title').class(styles.title)).children(additionTitle(count)),
    GroupAdditionCount(h, {
      onEnter: options.onEnter,
      onLeave: options.onLeave,
      onStep: options.onStep,
      props: {
        field: countField(draft),
        isLocked: draft.isSubmitted || isBusy(progress),
      },
    }),
    dialog.description(h.p.id('addition-description').class(styles.text)).children(additionDescription(count)),
    h.p
      .id('addition-error')
      .attr('role', 'alert')
      .class(styles.error)
      .children(Option.getOrUndefined(progressFailure(progress))),
    GroupAdditionDialogActions(h, options),
  ];
};

/**
 * The modal dialog (`#addition-dialog`) that adds images to a group: it asks how many paid images to submit from the
 * group's saved prompt, references and resolution, and confirms the paid submission. A presentational view: its
 * owner holds the addition and runs its submission.
 */
export const GroupAdditionDialog = <Msg>(h: Html.H<Msg>, options: GroupAdditionDialogOptions<Msg>) => {
  return Modal(h, {
    onClose: options.onClose,
    props: {
      id: ModalIdSchema.make('addition-dialog'),
      open: options.props.open,
    },
    view: (dialog) => {
      return ModalPanel(h, {
        parts: dialog,
        view: [
          FormControl(h, {
            onSubmit: () => {
              return options.onSubmit;
            },
            view: (form) => {
              return form.root(h.form).children(
                ...GroupAdditionDialogContent(h, {
                  ...options,
                  parts: dialog,
                }),
              );
            },
          }),
        ],
      });
    },
  });
};
