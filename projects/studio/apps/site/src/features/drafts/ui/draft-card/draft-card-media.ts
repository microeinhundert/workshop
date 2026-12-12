import type { Html } from '@effect/ui/html';
import { CameraIcon } from '@microeinhundert/studio-icons';
import { AmbientBackdropStill, Chip, Spinner } from '@microeinhundert/studio-ui';
import { Array, Option, String } from 'effect';
import { Base64 } from 'effect/encoding';

import type { DraftCardData, DraftCardRole } from '#src/features/drafts/model/draft-card.ts';
import { UploadStageIdSchema } from '#src/features/drafts/model/stage-catalog.ts';
import { STAGE_TITLES } from '#src/features/drafts/model/stage-title.ts';
import { photoSlot, uploadSlotLabel } from '#src/features/drafts/model/upload-slot.ts';
import { photoSaveIn, type UploadStatus } from '#src/features/drafts/model/upload-status.ts';
import { type DraftCardUploadChoice, DraftCardUploadInput } from '#src/features/drafts/ui/draft-card/draft-card-upload.ts';
import { dataUrl } from '#src/shared/lib/data-url.ts';

import styles from '#src/features/drafts/ui/draft-card/draft-card.module.css';

/**
 * Options of {@link DraftCardMedia}.
 */
export interface DraftCardMediaOptions<Msg> {
  /**
   * The message that the user chose photos for a picture.
   */
  readonly onChooseFiles: DraftCardUploadChoice<Msg>;
  /**
   * Whether the host lets the card upload photos, the card whose pictures it shows and where the card's save stands.
   */
  readonly props: {
    readonly canUpload: boolean;
    readonly card: DraftCardData;
    readonly upload: UploadStatus;
  };
}

/**
 * Options of {@link DraftCardMediaFigure}.
 */
interface DraftCardMediaFigureOptions<Msg> extends Pick<DraftCardMediaOptions<Msg>, 'onChooseFiles'> {
  /**
   * What the media shows, and the role of the attachment the figure shows.
   */
  readonly props: DraftCardMediaOptions<Msg>['props'] & {
    readonly role: DraftCardRole;
  };
}

/**
 * Whether the figure of a role is the upload control of its photo: the card offers the role and the host uploads files.
 */
const takesPhoto = <Msg>({ props }: DraftCardMediaFigureOptions<Msg>) => {
  return props.canUpload && Array.contains(props.card.photos, props.role);
};

/**
 * What a figure is called as an upload control: it asks for the photo of its role, or replaces the one attached.
 */
const uploadLabel = ({ attachments }: DraftCardData, role: DraftCardRole) => {
  if (attachments[role]) {
    return `Replace your ${String.toLowerCase(STAGE_TITLES.get(role))}`;
  }

  return uploadSlotLabel(photoSlot(role));
};

/**
 * What a stand-in says: the image is attached but could not be previewed, the figure asks for it, or it is not
 * attached yet.
 */
const emptyNote = <Msg>(options: DraftCardMediaFigureOptions<Msg>) => {
  const { card, role } = options.props;

  if (card.attachments[role]) {
    return 'Preview unavailable';
  }

  if (takesPhoto(options)) {
    return uploadLabel(card, role);
  }

  return 'Not attached yet';
};

/**
 * The data URL a figure draws its picture from: the photo the card uploads for its role, once read from the chosen
 * file, or else the thumbnail of the attachment; none while it has neither.
 */
const pictureSource = <Msg>({ props }: DraftCardMediaFigureOptions<Msg>) => {
  const uploading = Option.flatMap(photoSaveIn(props.upload, photoSlot(props.role)), ({ preview }) => {
    return preview;
  });

  return Option.orElse(uploading, () => {
    return Option.map(
      Array.findFirst(props.card.thumbnails, (candidate) => {
        return candidate.role === props.role;
      }),
      ({ data, mime }) => {
        return dataUrl({
          data: Base64.encode(data),
          mime,
        });
      },
    );
  });
};

/**
 * The stand-in of a figure without a picture: what it holds or asks for, beneath a camera where a press uploads the
 * photo.
 */
const DraftCardMediaEmpty = <Msg>(h: Html.H<Msg>, options: DraftCardMediaFigureOptions<Msg>) => {
  const icon = takesPhoto(options) ? [CameraIcon(h)] : [];

  return h.div.class(styles.empty).children(...icon, h.span.children(emptyNote(options)));
};

/**
 * The picture of one attachment, as the data URL its thumbnail travels as or the photo the card uploads, shown whole in
 * its frame over a blurred copy of itself, or a stand-in that says what the figure holds or asks for.
 */
const DraftCardMediaPicture = <Msg>(h: Html.H<Msg>, options: DraftCardMediaFigureOptions<Msg>) => {
  return Option.match(pictureSource(options), {
    onNone: () => {
      return DraftCardMediaEmpty(h, options);
    },
    onSome: (src) => {
      return h.div.class(styles.still).children(
        AmbientBackdropStill(h, {
          props: src,
        }),
        h.img.attr('src', src).attr('alt', STAGE_TITLES.get(options.props.role)).class(styles.picture),
      );
    },
  });
};

/**
 * What lies over a picture while the card uploads its photo: a badge of a spinner and the word that says so, the photo
 * lightly dimmed beneath it so it stays in sight; nothing for a figure whose photo is not uploading. The card's status
 * line announces the upload.
 */
const DraftCardMediaUploading = <Msg>(h: Html.H<Msg>, options: DraftCardMediaFigureOptions<Msg>) => {
  const { role, upload } = options.props;

  if (Option.isNone(photoSaveIn(upload, photoSlot(role)))) {
    return [];
  }

  return [
    h.div
      .attr('aria-hidden', 'true')
      .class(styles.uploading)
      .children(h.span.class(styles.uploadingBadge).children(Spinner(h), 'Uploading…')),
  ];
};

/**
 * The caption of a figure, laid over its corner: the title of its role.
 */
const DraftCardMediaCaption = <Msg>(h: Html.H<Msg>, options: DraftCardMediaFigureOptions<Msg>) => {
  return Chip(h, {
    element: h.figcaption.class(styles.caption),
    props: {
      label: STAGE_TITLES.get(options.props.role),
      size: 'compact',
      tone: 'glass',
    },
  });
};

/**
 * The picture of a figure that takes its own photo: a label around the picture and its hidden file input, so a press
 * anywhere on the picture opens the browser's picker.
 */
const DraftCardMediaUpload = <Msg>(h: Html.H<Msg>, options: DraftCardMediaFigureOptions<Msg>) => {
  const { card, role, upload } = options.props;

  return h.label.class(styles.uploadPicture).children(
    DraftCardMediaPicture(h, options),
    ...DraftCardMediaUploading(h, options),
    DraftCardUploadInput(h, {
      onChooseFiles: options.onChooseFiles,
      props: {
        label: uploadLabel(card, role),
        slot: photoSlot(role),
        upload,
      },
    }),
  );
};

/**
 * One attachment of the draft: its picture, which is the upload control of its photo where the card takes one, with
 * its caption laid over its corner.
 */
const DraftCardMediaFigure = <Msg>(h: Html.H<Msg>, options: DraftCardMediaFigureOptions<Msg>) => {
  if (takesPhoto(options)) {
    return h.figure.class(styles.figure).children(DraftCardMediaUpload(h, options), DraftCardMediaCaption(h, options));
  }

  return h.figure.class(styles.figure).children(DraftCardMediaPicture(h, options), DraftCardMediaCaption(h, options));
};

/**
 * The scene and person pictures of a draft side by side, each with its caption and, where the card takes its photo,
 * each the upload control of its own; an image not attached yet is a short slot that takes the height of the picture
 * beside it.
 */
export const DraftCardMedia = <Msg>(h: Html.H<Msg>, options: DraftCardMediaOptions<Msg>) => {
  return h.div.class(styles.media).children(
    ...Array.map(UploadStageIdSchema.literals, (role) => {
      return DraftCardMediaFigure(h, {
        onChooseFiles: options.onChooseFiles,
        props: {
          ...options.props,
          role,
        },
      });
    }),
  );
};
