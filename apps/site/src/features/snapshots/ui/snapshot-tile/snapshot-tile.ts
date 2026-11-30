import type { Html } from '@effect/ui/html';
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
 * Options of {@link SnapshotTile}: the snapshot it shows, as its `props`, the message a press on it sends (`onOpen`)
 * and the message a press on its Copy ID button sends (`onCopyId`).
 */
export interface SnapshotTileOptions<Msg> {
  readonly onCopyId: Msg;
  readonly onOpen: Msg;
  readonly props: Snapshot;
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
 * The button that opens the snapshot's lightbox: it covers the tile with the preview and the facts.
 */
const SnapshotTileOpen = <Msg>(h: Html.H<Msg>, options: SnapshotTileOptions<Msg>) => {
  const snapshot = options.props;

  return h.button
    .attrs({
      'aria-label': `Open ${snapshot.title}`,
      type: 'button',
    })
    .on('click', options.onOpen)
    .class(styles.open)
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
      SnapshotTileFacts(h, options),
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
    .attr('aria-label', `Copy ID of ${options.props.title}`)
    .class(styles.copyId)
    .children('Copy ID');
};

/**
 * One snapshot of the gallery: its preview, with the loading sweep while it loads and a crossed-out picture once it
 * could not be loaded, and along its foot its source, its capture date and original size, its licence with what it
 * asks of a reuser, and its authenticity status. It holds two sibling buttons, never one in the other: one named "Open"
 * and its title, which fills the tile and opens the snapshot's lightbox, and "Copy ID", which copies the snapshot's ID
 * and shows over the tile's corner; the grid loads only the thumbnail.
 */
export const SnapshotTile = <Msg>(h: Html.H<Msg>, options: SnapshotTileOptions<Msg>) => {
  return h.div.class(styles.tile, IMAGE_SHEEN).children(SnapshotTileOpen(h, options), SnapshotTileCopyId(h, options));
};
