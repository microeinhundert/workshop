import type { Html } from '@effect/ui/html';
import { Spinner } from '@microeinhundert/studio-ui/shared/ui/spinner/spinner.ts';
import { VISUALLY_HIDDEN } from '@microeinhundert/studio-ui/shared/ui/visually-hidden/visually-hidden.ts';
import { Array, Option, Predicate } from 'effect';

import type { DraftCardData } from '#src/features/drafts/model/draft-card.ts';
import { type UploadSlot, uploadSlotLabel } from '#src/features/drafts/model/upload-slot.ts';
import { photoSaveIn, type UploadStatus, UploadStatusSchema } from '#src/features/drafts/model/upload-status.ts';

import styles from '#src/features/drafts/ui/draft-card/draft-card.module.css';

/**
 * The message that the user chose photos for a slot of the card.
 */
export type DraftCardUploadChoice<Msg> = (slot: UploadSlot, files: readonly File[]) => Msg;

/**
 * Options of {@link DraftCardUpload}.
 */
export interface DraftCardUploadOptions<Msg> {
  /**
   * The message that the user chose photos.
   */
  readonly onChooseFiles: DraftCardUploadChoice<Msg>;
  /**
   * Whether the host lets the card upload photos, the card, whose reference photo it asks for, if any, and where the
   * card's save stands.
   */
  readonly props: {
    readonly canUpload: boolean;
    readonly card: DraftCardData;
    readonly upload: UploadStatus;
  };
}

/**
 * Options of {@link DraftCardUploadInput}.
 */
export interface DraftCardUploadInputOptions<Msg> extends Pick<DraftCardUploadOptions<Msg>, 'onChooseFiles'> {
  /**
   * The slot the input takes a photo for, what it is called and where the card's save stands.
   */
  readonly props: {
    readonly label: string;
    readonly slot: UploadSlot;
    readonly upload: UploadStatus;
  };
}

/**
 * What the card says while a host offers no file upload: photos cannot be added from the card.
 */
const UPLOADS_UNAVAILABLE = 'This ChatGPT app cannot upload files, so photos cannot be added from this card.';

/**
 * The hidden file input of a slot, which the browser opens its picker for when the label around it is pressed,
 * disabled while the card saves. It reports each choice once, with its slot.
 */
export const DraftCardUploadInput = <Msg>(h: Html.H<Msg>, options: DraftCardUploadInputOptions<Msg>) => {
  const { label, slot, upload } = options.props;

  return h.input
    .attrs({
      accept: 'image/*',
      'aria-label': label,
      type: 'file',
    })
    .disabled(UploadStatusSchema.guards.Saving(upload))
    .class(VISUALLY_HIDDEN)
    .value('')
    .on('change', ({ files }) => {
      return options.onChooseFiles(slot, files);
    });
};

/**
 * Whether the card takes any photo: one through a picture, or the reference photo it asks for.
 */
const takesPhotos = ({ photos, upload }: DraftCardData) => {
  return Array.isReadonlyArrayNonEmpty(photos) || Predicate.isNotUndefined(upload);
};

/**
 * Options of {@link uploadButtonText}.
 */
interface UploadButtonTextOptions {
  /**
   * The slot the button takes a photo for and where the card's save stands.
   */
  readonly props: {
    readonly slot: UploadSlot;
    readonly upload: UploadStatus;
  };
}

/**
 * What the button of a reference photo shows: what it asks for, or a spinner and the word that says so while the card
 * uploads the photo chosen through it.
 */
const uploadButtonText = <Msg>(h: Html.H<Msg>, options: UploadButtonTextOptions) => {
  const { slot, upload } = options.props;

  if (Option.isSome(photoSaveIn(upload, slot))) {
    return [Spinner(h), 'Uploading…'];
  }

  return [uploadSlotLabel(slot)];
};

/**
 * The upload of the reference photo the card asks for: a button-like label around its file input. A host without file
 * upload gets a note instead, on any card that takes photos; a card that asks for no reference photo gets nothing.
 */
export const DraftCardUpload = <Msg>(h: Html.H<Msg>, options: DraftCardUploadOptions<Msg>) => {
  const { canUpload, card, upload } = options.props;

  if (!canUpload && takesPhotos(card)) {
    return [h.p.class(styles.uploadNote).children(UPLOADS_UNAVAILABLE)];
  }

  if (!canUpload || Predicate.isUndefined(card.upload)) {
    return [];
  }

  const label = uploadSlotLabel(card.upload);

  return [
    h.label.class(styles.uploadButton).children(
      ...uploadButtonText(h, {
        props: {
          slot: card.upload,
          upload,
        },
      }),
      DraftCardUploadInput(h, {
        onChooseFiles: options.onChooseFiles,
        props: {
          label,
          slot: card.upload,
          upload,
        },
      }),
    ),
  ];
};
