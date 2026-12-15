import type { Html } from '@effect/ui/html';
import { LookupTable } from '@microeinhundert/effect-kit';
import { VISUALLY_HIDDEN } from '@microeinhundert/studio-ui';
import { Array, Function } from 'effect';

import { type UploadStatus, UploadStatusSchema } from '#src/features/drafts/model/upload-status.ts';

import styles from '#src/features/drafts/ui/draft-card/draft-card.module.css';

/**
 * Options of {@link DraftCardStatus}.
 */
export interface DraftCardStatusOptions {
  /**
   * Where the card's save stands.
   */
  readonly props: {
    readonly upload: UploadStatus;
  };
}

/**
 * What the card says while it saves, by what it saves: a photo, or the chosen mode, which also asks for the image.
 */
const SAVING = LookupTable.make({
  Mode: 'Saving your choice and starting the composition…',
  Photo: 'Uploading and saving your photo…',
});

/**
 * How the card shows what it says while it saves: the upload of a photo is drawn on the picture or the button that
 * uploads it, so its line is only announced; the save of a mode shows only a spinner in its button, so its line is
 * drawn.
 */
const SAVING_CLASSES = LookupTable.make({
  Mode: styles.uploadNote,
  Photo: VISUALLY_HIDDEN,
});

/**
 * What the card says once a save has taken longer than it waits quietly: it is still going, and the card must stay.
 */
const STILL_SAVING = 'Still saving. This is taking longer than usual, so keep this card open.';

/**
 * The lines that say a save is still going, once it is slow; none before.
 */
const slowNotes = (isSlow: boolean) => {
  if (!isSlow) {
    return [];
  }

  return [STILL_SAVING];
};

/**
 * What the card says of its save: that the photo or the mode is being saved, and that it is still going once it is
 * slow, or why it was not saved; nothing before the user chose one.
 */
export const DraftCardStatus = <Msg>(h: Html.H<Msg>, options: DraftCardStatusOptions) => {
  return UploadStatusSchema.match(options.props.upload, {
    Failed: ({ message }) => {
      return [h.p.attr('role', 'alert').class(styles.uploadFailure).children(message)];
    },
    Idle: Function.constant([]),
    Saving: ({ isSlow, what }) => {
      return [
        h.p.attr('role', 'status').class(SAVING_CLASSES.get(what._tag)).children(SAVING.get(what._tag)),
        ...Array.map(slowNotes(isSlow), (note) => {
          return h.p.attr('role', 'status').class(styles.uploadNote).children(note);
        }),
      ];
    },
  });
};
