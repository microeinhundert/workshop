import { type Html, HtmlKeyboard } from '@effect/ui/html';
import { StarIcon } from '@studio/icons/shared/ui/star.ts';
import type { Snapshot } from '@studio/image-search/shared/model/snapshot.ts';
import { Button } from '@studio/ui/shared/ui/button/button.ts';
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
 * Options of {@link SnapshotTile}: what it shows, as its `props`, the message a press on it sends (`onOpen`), the
 * message a press on its Copy ID button sends (`onCopyId`), and the messages the keys F (`onFavorite`) and R
 * (`onReject`) send while the tile has focus.
 */
export interface SnapshotTileOptions<Msg> {
  readonly onCopyId: Msg;
  readonly onFavorite: Msg;
  readonly onOpen: Msg;
  readonly onReject: Msg;
  readonly props: SnapshotTileProps;
}

/**
 * Options of {@link SnapshotTileFacts}: the snapshot it describes, as its `props`.
 */
interface SnapshotTileFactsOptions {
  readonly props: Snapshot;
}

/**
 * A snapshot's facts along its tile's foot, one per line: its source; its capture date and original size; where it was
 * taken with its evidence class; its licence with what it asks of a reuser; its authenticity status; and, while its
 * categories tell, whether it was taken indoors or outdoors, with the category that says so.
 */
const SnapshotTileFacts = <Msg>(h: Html.H<Msg>, options: SnapshotTileFactsOptions) => {
  const snapshot = options.props;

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
 * The star on the corner of a favorite's tile, which only marks it: the tile's Open button is the control.
 */
const SnapshotTileStar = <Msg>(h: Html.H<Msg>, options: SnapshotTileOptions<Msg>) => {
  if (!options.props.isFavorite) {
    return [];
  }

  return [
    h.span
      .attrs({
        'aria-hidden': 'true',
        'data-favorite': 'true',
      })
      .class(styles.star)
      .children(StarIcon(h)),
  ];
};

/**
 * Options of {@link SnapshotTilePicture}: the snapshot whose thumbnail it draws, as its `props`.
 */
interface SnapshotTilePictureOptions {
  readonly props: Snapshot;
}

/**
 * The tile's preview: the snapshot's thumbnail, with the loading sweep while it loads and a crossed-out picture once it
 * could not be loaded, unlabelled, since the Open button it lies in is named after the snapshot alone.
 */
const SnapshotTilePicture = <Msg>(h: Html.H<Msg>, options: SnapshotTilePictureOptions) => {
  const snapshot = options.props;

  return PreviewImage(h, {
    key: `snapshot-${snapshot.id}`,
    props: {
      alt: '',
      class: styles.picture,
      fallback: 'icon',
      sizes: TILE_SIZES,
      src: snapshot.thumbnail.url,
      srcset: '',
    },
  });
};

/**
 * The button that opens the snapshot's lightbox: it covers the tile with the preview, named "Open" and the snapshot's
 * title only, since its facts lie over it outside it.
 */
const SnapshotTileOpen = <Msg>(h: Html.H<Msg>, options: SnapshotTileOptions<Msg>) => {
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
    .class(styles.open)
    .children(
      SnapshotTilePicture(h, {
        props: snapshot,
      }),
      ...SnapshotTileStar(h, options),
    );
};

/**
 * The button over the tile's corner that copies the snapshot's ID.
 */
const SnapshotTileCopyId = <Msg>(h: Html.H<Msg>, options: SnapshotTileOptions<Msg>) => {
  return Button(h, {
    onPress: options.onCopyId,
    props: {
      type: 'button',
      variant: 'secondary',
    },
  })
    .attr('aria-label', `Copy ID of ${options.props.snapshot.title}`)
    .class(styles.copyId)
    .children('Copy ID');
};

/**
 * The button over the tile's corner that opens the snapshot's details, where its collections are: it sends the message
 * the Open button sends.
 */
const SnapshotTileCollect = <Msg>(h: Html.H<Msg>, options: SnapshotTileOptions<Msg>) => {
  return Button(h, {
    onPress: options.onOpen,
    props: {
      type: 'button',
      variant: 'secondary',
    },
  })
    .attr('aria-label', `Add ${options.props.snapshot.title} to a collection`)
    .class(styles.collect)
    .children('Collections');
};

/**
 * One snapshot of the gallery: its preview, with the loading sweep while it loads and a crossed-out picture once it
 * could not be loaded, and along its foot its source, its capture date and original size, its licence with what it
 * asks of a reuser, and its authenticity status. It holds three sibling buttons, never one in the other: one named
 * "Open" and its title, which fills the tile and opens the snapshot's lightbox, "Copy ID", which copies the snapshot's
 * ID, and "Collections", which opens the lightbox, whose panel lists the collections to put it in; the last two show over the
 * tile's corner; the grid loads only the thumbnail. The facts lie over the Open button's foot outside it, so the
 * button's name holds the text it shows, and a press on them reaches the button; the tile is a group named after the
 * snapshot's title, which holds its facts and its buttons together.
 */
export const SnapshotTile = <Msg>(h: Html.H<Msg>, options: SnapshotTileOptions<Msg>) => {
  return h.div
    .attrs({
      'aria-label': options.props.snapshot.title,
      role: 'group',
    })
    .class(styles.tile, IMAGE_SHEEN)
    .children(
      SnapshotTileOpen(h, options),
      SnapshotTileFacts(h, {
        props: options.props.snapshot,
      }),
      SnapshotTileCopyId(h, options),
      SnapshotTileCollect(h, options),
    );
};
