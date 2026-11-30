import { type Html, HtmlKeyboard } from '@effect/ui/html';
import { StarIcon } from '@studio/icons/shared/ui/star.ts';
import type { Snapshot } from '@studio/image-search/shared/model/snapshot.ts';
import { IMAGE_SHEEN } from '@studio/ui/shared/ui/loading/loading.ts';
import { PreviewImage } from '@studio/ui/shared/ui/preview-image/preview-image.ts';
import { Array, Option } from 'effect';

import { authenticityLabel, captureLabel, licenceLabel, obligationsLabel, originsLabel, resolutionLabel, settingLabel } from '#src/features/snapshots/model/snapshot-facts.ts';
import { locationLabel } from '#src/features/snapshots/model/snapshot-location-label.ts';

import styles from '#src/features/snapshots/ui/snapshot-tile/snapshot-tile.module.css';

/**
 * The widths a snapshot's preview is drawn at: a gallery cell is a row's share of the screen, never wider than the
 * preview Commons renders.
 */
const TILE_SIZES = '(min-width: 64rem) 25vw, 50vw';

/**
 * Props of {@link SnapshotTile}: the snapshot it shows, and whether the person saved it as a favorite.
 */
export interface SnapshotTileProps {
  readonly isFavorite: boolean;
  readonly snapshot: Snapshot;
}

/**
 * Options of {@link SnapshotTile}: what it shows, as its `props`, the message a press sends (`onOpen`), and the
 * messages the keys F (`onFavorite`) and R (`onReject`) send while the tile has focus.
 */
export interface SnapshotTileOptions<Msg> {
  readonly onFavorite: Msg;
  readonly onOpen: Msg;
  readonly onReject: Msg;
  readonly props: SnapshotTileProps;
}

/**
 * Options of {@link SnapshotTileFacts}: the snapshot it describes, as its `props`.
 */
interface SnapshotTileFactsOptions {
  readonly props: SnapshotTileProps;
}

/**
 * A snapshot's facts along its tile's foot, one per line: its source; its capture date and original size; where it was
 * taken with its evidence class; its licence with what it asks of a reuser; its authenticity status; and, while its
 * categories tell, whether it was taken indoors or outdoors, with the category that says so.
 */
const SnapshotTileFacts = <Msg>(h: Html.H<Msg>, options: SnapshotTileFactsOptions) => {
  const { snapshot } = options.props;

  return h.span.class(styles.facts).children(
    h.span.class(styles.source).children(originsLabel(snapshot)),
    h.span.children(`${captureLabel(snapshot.captureDate)} · ${resolutionLabel(snapshot.original)}`),
    h.span.children(locationLabel(snapshot.location)),
    h.span.children(`${licenceLabel(snapshot.licence)} · ${obligationsLabel(snapshot.licence.kind)}`),
    h.span.children(authenticityLabel(snapshot.authenticity.status)),
    ...Array.map(Option.toArray(settingLabel(snapshot.setting)), (setting) => {
      return h.span.children(setting);
    }),
  );
};

/**
 * The keys of a focused tile: F favorites its snapshot or takes the favorite back, R rejects it.
 */
const tileKeys = <Msg>(options: SnapshotTileOptions<Msg>) => {
  return HtmlKeyboard.shortcuts([
    {
      key: 'f',
      message: options.onFavorite,
    },
    {
      key: 'r',
      message: options.onReject,
    },
  ]);
};

/**
 * The star on the corner of a favorite's tile, which only marks it: the tile itself is the button.
 */
const SnapshotTileStar = <Msg>(h: Html.H<Msg>, options: SnapshotTileFactsOptions) => {
  if (!options.props.isFavorite) {
    return [];
  }

  return [h.span.attr('aria-hidden', 'true').class(styles.star).children(StarIcon(h))];
};

/**
 * One snapshot of the gallery: its preview, with the loading sweep while it loads and a crossed-out picture once it
 * could not be loaded, and along its foot its source, its capture date and original size, its licence with what it
 * asks of a reuser, and its authenticity status. It is a button named "Open" and its title, which opens the snapshot's
 * lightbox; the grid loads only the thumbnail. A star marks a favorite, and while the tile has focus F favorites it or
 * takes the favorite back and R rejects it.
 */
export const SnapshotTile = <Msg>(h: Html.H<Msg>, options: SnapshotTileOptions<Msg>) => {
  const { snapshot } = options.props;

  return h.button
    .attrs({
      'aria-keyshortcuts': 'F R',
      'aria-label': `Open ${snapshot.title}`,
      type: 'button',
    })
    .on('click', options.onOpen)
    .on('keydown', tileKeys(options), {
      preventDefault: true,
    })
    .class(styles.tile, IMAGE_SHEEN)
    .children(
      PreviewImage(h, {
        key: `snapshot-${snapshot.id}`,
        props: {
          alt: '',
          class: styles.picture,
          fallback: 'labelled',
          sizes: TILE_SIZES,
          src: snapshot.thumbnail.url,
          srcset: '',
        },
      }),
      ...SnapshotTileStar(h, options),
      SnapshotTileFacts(h, options),
    );
};
