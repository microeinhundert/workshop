import type { Html } from '@effect/ui/html';
import { VISUALLY_HIDDEN } from '@microeinhundert/studio-ui/shared/ui/visually-hidden/visually-hidden.ts';
import { Function, Option } from 'effect';

import { type UploadSlot, uploadSlotLabel } from '#src/features/drafts/model/upload-slot.ts';
import { type UploadStatus, UploadStatusSchema } from '#src/features/drafts/model/upload-status.ts';

import styles from '#src/features/drafts/ui/draft-card/draft-card.module.css';

/**
 * Options of {@link DraftCardUpload}.
 */
export interface DraftCardUploadOptions<Msg> {
  /**
   * The message that the user chose photos.
   */
  readonly onChooseFiles: (files: readonly File[]) => Msg;
  /**
   * Whether the host lets the card upload photos, the slot the card asks a photo for, if any, and where its upload
   * stands.
   */
  readonly props: {
    readonly canUpload: boolean;
    readonly slot: undefined | UploadSlot;
    readonly status: UploadStatus;
  };
}

/**
 * Options of {@link DraftCardUploadControl}.
 */
interface DraftCardUploadControlOptions<Msg> extends Pick<DraftCardUploadOptions<Msg>, 'onChooseFiles'> {
  /**
   * The slot the control asks a photo for and where its upload stands.
   */
  readonly props: {
    readonly slot: UploadSlot;
    readonly status: UploadStatus;
  };
}

/**
 * Options of {@link DraftCardUploadStatus}.
 */
interface DraftCardUploadStatusOptions {
  /**
   * Where the card's upload stands.
   */
  readonly props: UploadStatus;
}

/**
 * What the card says while a host offers no file upload: the photo cannot be added from the card.
 */
const UPLOADS_UNAVAILABLE = 'This ChatGPT app cannot upload files, so the photo cannot be added from this card.';

/**
 * What the card says while the chosen photo is uploaded and saved.
 */
const SAVING = 'Uploading and saving your photo…';

/**
 * What the card says of its upload: that the photo is being saved, or why it was not; nothing before a photo is
 * chosen.
 */
const DraftCardUploadStatus = <Msg>(h: Html.H<Msg>, options: DraftCardUploadStatusOptions) => {
  return UploadStatusSchema.match(options.props, {
    Failed: ({ message }) => {
      return [h.p.attr('role', 'alert').class(styles.uploadFailure).children(message)];
    },
    Idle: Function.constant([]),
    Saving: () => {
      return [h.p.attr('role', 'status').class(styles.uploadNote).children(SAVING)];
    },
  });
};

/**
 * The control that asks for the slot's photo: a button-like label around a hidden file input, which the browser opens
 * its picker for, disabled while a chosen photo is being saved. The input reports each choice once.
 */
const DraftCardUploadControl = <Msg>(h: Html.H<Msg>, options: DraftCardUploadControlOptions<Msg>) => {
  const { slot, status } = options.props;

  return [
    h.label.class(styles.uploadButton).children(
      uploadSlotLabel(slot),
      h.input
        .attrs({
          accept: 'image/*',
          type: 'file',
        })
        .disabled(UploadStatusSchema.guards.Saving(status))
        .class(VISUALLY_HIDDEN)
        .value('')
        .on('change', ({ files }) => {
          return options.onChooseFiles(files);
        }),
    ),
    ...DraftCardUploadStatus(h, {
      props: status,
    }),
  ];
};

/**
 * The upload of the photo the card asks for: its control, or a note that the host offers no file upload; nothing for a
 * card that asks for no photo.
 */
export const DraftCardUpload = <Msg>(h: Html.H<Msg>, options: DraftCardUploadOptions<Msg>) => {
  const { canUpload, slot, status } = options.props;

  return Option.match(Option.fromUndefinedOr(slot), {
    onNone: Function.constant([]),
    onSome: (asked) => {
      if (!canUpload) {
        return [h.p.class(styles.uploadNote).children(UPLOADS_UNAVAILABLE)];
      }

      return [
        h.div.class(styles.upload).children(
          ...DraftCardUploadControl(h, {
            onChooseFiles: options.onChooseFiles,
            props: {
              slot: asked,
              status,
            },
          }),
        ),
      ];
    },
  });
};
