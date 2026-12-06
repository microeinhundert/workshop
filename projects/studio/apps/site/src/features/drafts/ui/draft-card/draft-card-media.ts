import type { Html } from '@effect/ui/html';
import { Chip } from '@microeinhundert/studio-ui/shared/ui/chip/chip.ts';
import { Array, Option } from 'effect';
import { Base64 } from 'effect/encoding';

import type { DraftCard, DraftCardRole } from '#src/features/drafts/model/draft-card.ts';
import { STAGE_TITLES } from '#src/features/drafts/model/stage-title.ts';

import styles from '#src/features/drafts/ui/draft-card/draft-card.module.css';

/**
 * Options of {@link DraftCardMedia}.
 */
export interface DraftCardMediaOptions {
  /**
   * The card whose pictures it shows.
   */
  readonly props: {
    readonly card: DraftCard;
  };
}

/**
 * Options of {@link DraftCardFigure}.
 */
interface DraftCardFigureOptions {
  /**
   * The card and the role of the attachment it shows.
   */
  readonly props: {
    readonly card: DraftCard;
    readonly role: DraftCardRole;
  };
}

/**
 * What a stand-in says: the image is attached but could not be previewed, or it is not attached yet.
 */
const emptyNote = ({ attachments }: DraftCard, role: DraftCardRole) => {
  if (attachments[role]) {
    return 'Preview unavailable';
  }

  return 'Not attached yet';
};

/**
 * The picture of one attachment, as the data URL its thumbnail travels as, or a stand-in that says the image is not
 * attached yet.
 */
const DraftCardPicture = <Msg>(h: Html.H<Msg>, options: DraftCardFigureOptions) => {
  const { card, role } = options.props;

  const thumbnail = Array.findFirst(card.thumbnails, (candidate) => {
    return candidate.role === role;
  });

  return Option.match(thumbnail, {
    onNone: () => {
      return h.div.class(styles.empty).children(emptyNote(card, role));
    },
    onSome: ({ data, mime }) => {
      return h.img
        .attr('src', `data:${mime};base64,${Base64.encode(data)}`)
        .attr('alt', STAGE_TITLES.get(role))
        .class(styles.picture);
    },
  });
};

/**
 * One attachment of the draft: its picture, with its caption laid over its corner.
 */
const DraftCardFigure = <Msg>(h: Html.H<Msg>, options: DraftCardFigureOptions) => {
  return h.figure.class(styles.figure).children(
    DraftCardPicture(h, options),
    Chip(h, {
      element: h.figcaption.class(styles.caption),
      props: {
        label: STAGE_TITLES.get(options.props.role),
        size: 'compact',
        tone: 'glass',
      },
    }),
  );
};

/**
 * The scene and person pictures of a draft side by side, each with its caption; an image not attached yet is a short
 * slot that takes the height of the picture beside it.
 */
export const DraftCardMedia = <Msg>(h: Html.H<Msg>, options: DraftCardMediaOptions) => {
  const { card } = options.props;

  return h.div.class(styles.media).children(
    DraftCardFigure(h, {
      props: {
        card,
        role: 'scene',
      },
    }),
    DraftCardFigure(h, {
      props: {
        card,
        role: 'person',
      },
    }),
  );
};
