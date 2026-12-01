import type { Html } from '@effect/ui/html';
import type { SnapshotDetail } from '@studio/image-search/shared/model/snapshot-detail.ts';
import { FactTile } from '@studio/ui/shared/ui/fact-tile/fact-tile.ts';
import { FactTiles, FactTilesIdSchema } from '@studio/ui/shared/ui/fact-tiles/fact-tiles.ts';
import { Array } from 'effect';

import { photoFactsOf } from '#src/features/snapshots/model/snapshot-photo-facts.ts';
import { sourceBadgeOf } from '#src/features/snapshots/model/snapshot-source-badge.ts';
import { SNAPSHOT_SOURCE_ICONS } from '#src/features/snapshots/ui/snapshot-source-badge/snapshot-source-icons.ts';

import styles from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.module.css';

/**
 * Options of {@link SnapshotLightboxPhoto}: the detail whose facts it states, as its `props`.
 */
export interface SnapshotLightboxPhotoOptions {
  readonly props: SnapshotDetail;
}

/**
 * The tile of the source: the provider's glyph before the name of the provider that listed the snapshot first.
 */
const SnapshotLightboxPhotoSource = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxPhotoOptions) => {
  const badge = sourceBadgeOf(options.props);

  return FactTile(h, {
    props: 'Source',
    view: [h.span.class(styles.source).children(SNAPSHOT_SOURCE_ICONS.get(badge.provider)(h), h.span.children(badge.label))],
  }).key('Source');
};

/**
 * The facts of the photograph as tiles under "About the photo": its source under its glyph, then its licence, size,
 * format, capture date, camera and creator, each keyed by its name.
 */
export const SnapshotLightboxPhoto = <Msg>(h: Html.H<Msg>, options: SnapshotLightboxPhotoOptions) => {
  return FactTiles(h, {
    props: {
      id: FactTilesIdSchema.make('snapshot-photo-title'),
      title: 'About the photo',
    },
    view: [
      SnapshotLightboxPhotoSource(h, options),
      ...Array.map(photoFactsOf(options.props), (fact) => {
        return FactTile(h, {
          props: fact.term,
          view: [fact.value],
        }).key(fact.term);
      }),
    ],
  }).key('photo');
};
