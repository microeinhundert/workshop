import type { Html } from '@effect/ui/html';
import { AmbientBackdropStill } from '@microeinhundert/studio-ui/shared/ui/ambient-backdrop/ambient-backdrop-still.ts';
import { Eyebrow } from '@microeinhundert/studio-ui/shared/ui/eyebrow/eyebrow.ts';
import { Array, Option } from 'effect';

import { MISSING_PICTURE_NOTE, snapshotCardEyebrow, tileName } from '#src/features/snapshots/model/snapshot-card-labels.ts';
import type { SnapshotCardSchema, SnapshotCardTile } from '#src/features/snapshots/model/snapshot-card.ts';

import styles from '#src/features/snapshots/ui/snapshot-card/snapshot-card.module.css';

/**
 * Options of {@link SnapshotCard}.
 */
interface SnapshotCardOptions {
  /**
   * The card.
   */
  readonly props: typeof SnapshotCardSchema.Type;
}

/**
 * Options of {@link SnapshotCardTileView} and {@link SnapshotCardPicture}.
 */
interface SnapshotCardTileOptions {
  /**
   * The tile.
   */
  readonly props: SnapshotCardTile;
}

/**
 * The picture of a tile, drawn from the base64 thumbnail the tool result carries and contained whole over a blurred copy
 * of itself, as the result card draws its pictures; or the note that it has none.
 */
const SnapshotCardPicture = <Msg>(h: Html.H<Msg>, options: SnapshotCardTileOptions) => {
  const tile = options.props;

  return Option.match(Option.fromUndefinedOr(tile.picture), {
    onNone: () => {
      return h.div.class(styles.note).children(h.span.children(MISSING_PICTURE_NOTE));
    },
    onSome: (picture) => {
      const src = `data:${picture.mime};base64,${picture.data}`;

      return h.div.class(styles.still).children(
        AmbientBackdropStill(h, {
          props: src,
        }),
        h.img
          .attrs({
            alt: tileName(tile),
            src,
          })
          .class(styles.picture),
      );
    },
  });
};

/**
 * One snapshot of the card: its picture, then its title and its snapshot ID, by which the person names it in the chat.
 */
const SnapshotCardTileView = <Msg>(h: Html.H<Msg>, options: SnapshotCardTileOptions) => {
  const tile = options.props;

  return h.article
    .attr('aria-label', tileName(tile))
    .class(styles.tile)
    .children(SnapshotCardPicture(h, options), h.p.class(styles.title).children(tileName(tile)), h.p.class(styles.id).children(tile.id));
};

/**
 * The card that shows snapshots in the chat for the person to choose among: a header, then a grid of their thumbnails,
 * each with its title and snapshot ID. It only shows; the person answers in the conversation.
 */
export const SnapshotCard = <Msg>(h: Html.H<Msg>, options: SnapshotCardOptions) => {
  const { snapshots } = options.props;

  return h.section
    .attr('aria-label', 'Snapshots')
    .class(styles.card)
    .children(
      h.header.class(styles.header).children(Eyebrow(h).children(snapshotCardEyebrow(snapshots.length))),
      h.div.class(styles.tiles).children(
        ...Array.map(snapshots, (tile) => {
          return SnapshotCardTileView(h, {
            props: tile,
          });
        }),
      ),
    );
};
