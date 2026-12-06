import type { Html } from '@effect/ui/html';
import { Button } from '@microeinhundert/studio-ui/shared/ui/button/button.ts';
import { Array, Function } from 'effect';

import type { DraftCard } from '#src/features/drafts/model/draft-card.ts';
import type { ChosenMode } from '#src/features/drafts/model/mode-choice.ts';
import { type UploadStatus, UploadStatusSchema } from '#src/features/drafts/model/upload-status.ts';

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
    readonly card: DraftCard;
    readonly upload: UploadStatus;
  };
}

/**
 * Options of {@link DraftCardModesStatus}.
 */
interface DraftCardModesStatusOptions {
  /**
   * Where the save of the chosen mode stands.
   */
  readonly props: UploadStatus;
}

/**
 * What the card says while the chosen mode is saved and the image is asked for.
 */
const STARTING = 'Saving your choice and starting the composition…';

/**
 * What the card says of the chosen mode: that it is being saved, or why it was not; nothing before a mode is chosen.
 */
const DraftCardModesStatus = <Msg>(h: Html.H<Msg>, options: DraftCardModesStatusOptions) => {
  return UploadStatusSchema.match(options.props, {
    Failed: ({ message }) => {
      return [h.p.attr('role', 'alert').class(styles.uploadFailure).children(message)];
    },
    Idle: Function.constant([]),
    Saving: () => {
      return [h.p.attr('role', 'status').class(styles.uploadNote).children(STARTING)];
    },
  });
};

/**
 * Options of {@link DraftCardMode}.
 */
interface DraftCardModeOptions<Msg> {
  /**
   * The message that the user chose the mode.
   */
  readonly onChoose: Msg;
  /**
   * The mode, whether it is the first the card offers and whether a chosen mode is being saved.
   */
  readonly props: {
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
 * One generation mode the card offers: its button above what it does, disabled while a chosen mode is being saved.
 */
const DraftCardMode = <Msg>(h: Html.H<Msg>, options: DraftCardModeOptions<Msg>) => {
  const { isFirst, isSaving, mode } = options.props;

  return h.li.class(styles.mode).children(
    Button(h, {
      onPress: options.onChoose,
      props: {
        disabled: isSaving,
        type: 'button',
        variant: variantOf(isFirst),
      },
    }).children(mode.label),
    h.p.class(styles.uploadNote).children(mode.details),
  );
};

/**
 * The generation modes the card offers, each a button with what it does beneath its name, and what the card says of
 * the chosen one; nothing for a card that offers no choice.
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
                isFirst: index === 0,
                isSaving: UploadStatusSchema.guards.Saving(upload),
                mode,
              },
            });
          }),
        ),
        ...DraftCardModesStatus(h, {
          props: upload,
        }),
      ),
  ];
};
