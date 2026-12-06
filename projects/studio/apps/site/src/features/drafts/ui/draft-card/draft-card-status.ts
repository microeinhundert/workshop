import type { Html } from '@effect/ui/html';
import { LookupTable } from '@microeinhundert/effect-kit';
import { Function } from 'effect';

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
 * What the card says of its save: that the photo or the mode is being saved, or why it was not; nothing before the
 * user chose one.
 */
export const DraftCardStatus = <Msg>(h: Html.H<Msg>, options: DraftCardStatusOptions) => {
  return UploadStatusSchema.match(options.props.upload, {
    Failed: ({ message }) => {
      return [h.p.attr('role', 'alert').class(styles.uploadFailure).children(message)];
    },
    Idle: Function.constant([]),
    Saving: ({ what }) => {
      return [h.p.attr('role', 'status').class(styles.uploadNote).children(SAVING.get(what._tag))];
    },
  });
};
