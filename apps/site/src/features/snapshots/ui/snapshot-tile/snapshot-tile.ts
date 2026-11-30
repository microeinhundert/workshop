import type { Html } from '@effect/ui/html';
import type { Snapshot } from '@studio/image-search/shared/model/snapshot.ts';
import { IMAGE_SHEEN } from '@studio/ui/shared/ui/loading/loading.ts';
import { PreviewImage } from '@studio/ui/shared/ui/preview-image/preview-image.ts';
import { Array, Option } from 'effect';

import { authenticityLabel, captureLabel, licenceLabel, obligationsLabel, resolutionLabel, settingLabel, sourceLabel } from '#src/features/snapshots/model/snapshot-facts.ts';
import { locationLabel } from '#src/features/snapshots/model/snapshot-location-label.ts';

import styles from '#src/features/snapshots/ui/snapshot-tile/snapshot-tile.module.css';

/**
 * The widths a snapshot's preview is drawn at: a gallery cell is a row's share of the screen, never wider than the
 * preview Commons renders.
 */
const TILE_SIZES = '(min-width: 64rem) 25vw, 50vw';

/**
 * Options of {@link SnapshotTile}: the snapshot it shows, as its `props`.
 */
export interface SnapshotTileOptions {
  readonly props: Snapshot;
}

/**
 * A snapshot's facts along its tile's foot, one per line: its source; its capture date and original size; where it was
 * taken with its evidence class; its licence with what it asks of a reuser; its authenticity status; and, while its
 * categories tell, whether it was taken indoors or outdoors, with the category that says so.
 */
const SnapshotTileFacts = <Msg>(h: Html.H<Msg>, options: SnapshotTileOptions) => {
  const snapshot = options.props;

  return h.span.class(styles.facts).children(
    h.span.class(styles.source).children(sourceLabel(snapshot.provider)),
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
 * One snapshot of the gallery: its preview, with the loading sweep while it loads and a crossed-out picture once it
 * could not be loaded, and along its foot its source, its capture date and original size, its licence with what it
 * asks of a reuser, and its authenticity status. It links to the photograph's page at its provider, which opens in a
 * new tab and names it by its title.
 */
export const SnapshotTile = <Msg>(h: Html.H<Msg>, options: SnapshotTileOptions) => {
  const snapshot = options.props;

  return h.a
    .attrs({
      'aria-label': snapshot.title,
      href: snapshot.sourceUrl,
      rel: 'noopener noreferrer',
      target: '_blank',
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
      SnapshotTileFacts(h, options),
    );
};
