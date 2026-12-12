import type { Html } from '@effect/ui/html';
import { ButtonControl } from '@microeinhundert/studio-ui/shared/ui/button/button.ts';
import { Spinner } from '@microeinhundert/studio-ui/shared/ui/spinner/spinner.ts';
import { Array } from 'effect';

import type { DraftCardData } from '#src/features/drafts/model/draft-card.ts';
import type { ChosenMode } from '#src/features/drafts/model/mode-choice.ts';
import { isSavingMode, type UploadStatus, UploadStatusSchema } from '#src/features/drafts/model/upload-status.ts';

import styles from '#src/features/drafts/ui/draft-card/draft-card.module.css';

/**
 * Options of {@link DraftCardModes}.
 */
export interface DraftCardModesOptions<Msg> {
  /**
   * The message that the user chose a generation mode.
   */
  readonly onChooseMode: (mode: ChosenMode) => Msg;
  /**
   * The card, whose modes it offers, none for a card that offers no choice, and where the save of the chosen one
   * stands.
   */
  readonly props: {
    readonly card: DraftCardData;
    readonly upload: UploadStatus;
  };
}

/**
 * Options of {@link DraftCardMode}.
 */
interface DraftCardModeOptions<Msg> {
  /**
   * The message that the user chose the mode.
   */
  readonly onChoose: Msg;
  /**
   * The mode, whether it is the first the card offers, whether a chosen mode is being saved and whether it is this one.
   */
  readonly props: {
    readonly isChosen: boolean;
    readonly isFirst: boolean;
    readonly isSaving: boolean;
    readonly mode: ChosenMode;
  };
}

/**
 * The look of a mode's button: the first mode is the primary button.
 */
const variantOf = (isFirst: boolean) => {
  if (isFirst) {
    return 'primary';
  }

  return 'secondary';
};

/**
 * The spinner of the mode the user chose, turning in its button while the choice is saved; nothing for another mode.
 */
const chosenSpinner = <Msg>(h: Html.H<Msg>, options: DraftCardModeOptions<Msg>) => {
  if (!options.props.isChosen) {
    return [];
  }

  return [Spinner(h)];
};

/**
 * One generation mode the card offers: its button above what it does, disabled while a chosen mode is being saved, the
 * chosen one with a spinner beside its name.
 */
const DraftCardMode = <Msg>(h: Html.H<Msg>, options: DraftCardModeOptions<Msg>) => {
  const { isFirst, isSaving, mode } = options.props;

  return h.li.class(styles.mode).children(
    ButtonControl(h, {
      onPress: options.onChoose,
      props: {
        disabled: isSaving,
        type: 'button',
        variant: variantOf(isFirst),
      },
    }).children(...chosenSpinner(h, options), mode.label),
    h.p.class(styles.uploadNote).children(mode.details),
  );
};

/**
 * The generation modes the card offers, each a button with what it does beneath its name; nothing for a card that
 * offers no choice.
 */
export const DraftCardModes = <Msg>(h: Html.H<Msg>, options: DraftCardModesOptions<Msg>) => {
  const { card, upload } = options.props;

  if (Array.isReadonlyArrayEmpty(card.modes)) {
    return [];
  }

  return [
    h.section
      .attr('aria-label', 'Generation mode')
      .class(styles.modes)
      .children(
        h.ul.class(styles.modeList).children(
          ...Array.map(card.modes, (mode, index) => {
            return DraftCardMode(h, {
              onChoose: options.onChooseMode(mode),
              props: {
                isChosen: isSavingMode(upload, mode.id),
                isFirst: index === 0,
                isSaving: UploadStatusSchema.guards.Saving(upload),
                mode,
              },
            });
          }),
        ),
      ),
  ];
};
