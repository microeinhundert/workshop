import type { Html } from '@effect/ui/html';
import { Option } from 'effect';

import type { LightboxPlace } from '#src/features/snapshots/model/snapshot-lightbox-place.ts';
import { SnapshotLightbox } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.ts';
import { SnapshotsPageMessage } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';

/**
 * Options of {@link SnapshotsPageLightbox}: where the lightbox is, as its `props`.
 */
export interface SnapshotsPageLightboxOptions {
  readonly props: LightboxPlace;
}

/**
 * The lightbox of the snapshot the address names, mounted for as long as the page so its close can play out: open while
 * the address names a snapshot, at the snapshot it names, and with the gallery's own record of it and its neighbours,
 * when the gallery holds them.
 */
export const SnapshotsPageLightbox = (h: Html.H<typeof SnapshotsPageMessage.Type>, options: SnapshotsPageLightboxOptions) => {
  const place = options.props;

  return SnapshotLightbox(h, {
    onEmit: {
      Closed: () => {
        return SnapshotsPageMessage.ClosedSnapshot();
      },
      RequestedClose: () => {
        return SnapshotsPageMessage.RequestedCloseSnapshot();
      },
      RequestedCopyId: () => {
        return SnapshotsPageMessage.RequestedCopyIdSnapshotLightbox();
      },
      RequestedNext: () => {
        return SnapshotsPageMessage.RequestedNextSnapshot();
      },
      RequestedPrevious: () => {
        return SnapshotsPageMessage.RequestedPreviousSnapshot();
      },
    },
    props: {
      card: place.shown,
      hasNext: Option.isSome(place.next),
      hasPrevious: Option.isSome(place.previous),
      id: place.id,
      isOpen: place.isOpen,
    },
  });
};
