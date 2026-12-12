import { type Html, HtmlKeyboard } from '@effect/ui/html';
import { StarIcon } from '@microeinhundert/studio-icons';
import type { Snapshot } from '@microeinhundert/studio-image-search';
import { AmbientBackdrop, IMAGE_SHEEN, PreviewImage } from '@microeinhundert/studio-ui';

import { SnapshotSourceBadge } from '#src/features/snapshots/ui/snapshot-source-badge/snapshot-source-badge.ts';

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
 * Options of {@link SnapshotTile}.
 */
export interface SnapshotTileOptions<Msg> {
  /**
   * The message the F key sends while the tile has focus.
   */
  readonly onFavorite: Msg;
  /**
   * The message a press on it sends.
   */
  readonly onOpen: Msg;
  /**
   * The message the R key sends while the tile has focus.
   */
  readonly onReject: Msg;
  /**
   * What it shows.
   */
  readonly props: SnapshotTileProps;
}

/**
 * Options of {@link SnapshotTileSource}.
 */
interface SnapshotTileSourceOptions {
  /**
   * The snapshot whose source it names.
   */
  readonly props: Snapshot;
}

/**
 * The badge over the tile's foot that names where the snapshot comes from: a small glyph of the provider that listed it
 * first and its short name, with a count of the other providers that list it. It lies over the Open button outside it
 * and lets a press through to it.
 */
const SnapshotTileSource = <Msg>(h: Html.H<Msg>, options: SnapshotTileSourceOptions) => {
  return h.span.class(styles.source).children(
    SnapshotSourceBadge(h, {
      props: {
        snapshot: options.props,
        tone: 'glass',
      },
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
 * The star badge on the corner of a favorite's tile, the only cue in the gallery that the snapshot is a favorite, which
 * only marks it: the tile's Open button is the control.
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
 * Options of {@link SnapshotTilePicture}.
 */
interface SnapshotTilePictureOptions {
  /**
   * The snapshot whose thumbnail it draws.
   */
  readonly props: Snapshot;
}

/**
 * The tile's preview: the snapshot's thumbnail shown whole over a blurred copy of itself, with the loading sweep while
 * it loads and a crossed-out picture once it could not be loaded, unlabelled, since the Open button it lies in is named
 * after the snapshot alone.
 */
const SnapshotTilePicture = <Msg>(h: Html.H<Msg>, options: SnapshotTilePictureOptions) => {
  const snapshot = options.props;

  return [
    AmbientBackdrop(h, {
      key: `snapshot-ambient-${snapshot.id}`,
      props: {
        sizes: TILE_SIZES,
        src: snapshot.thumbnail.url,
        srcset: '',
      },
    }),
    PreviewImage(h, {
      key: `snapshot-${snapshot.id}`,
      props: {
        alt: '',
        class: styles.picture,
        fallback: 'icon',
        sizes: TILE_SIZES,
        src: snapshot.thumbnail.url,
        srcset: '',
      },
    }),
  ];
};

/**
 * The button that opens the snapshot's lightbox: it covers the tile with the preview, named "Open" and the snapshot's
 * title only, since the badges lie over it outside it.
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
      ...SnapshotTilePicture(h, {
        props: snapshot,
      }),
    );
};

/**
 * One snapshot of the gallery: its preview, uncovered but for a small badge naming its source and, on a favorite, a
 * star badge, with the loading sweep while it loads and a crossed-out picture once it could not be loaded. The tile is
 * one button, named "Open" and its title, which fills it and opens the snapshot's lightbox, where the snapshot's facts,
 * its ID to copy and its collections are; the grid loads only the thumbnail. The badges lie over the button outside it,
 * so the button's name holds the text it shows, and a press on them reaches the button; the tile is a group named after
 * the snapshot's title, which holds the badges and the button together.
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
      SnapshotTileSource(h, {
        props: options.props.snapshot,
      }),
      ...SnapshotTileStar(h, options),
    );
};
