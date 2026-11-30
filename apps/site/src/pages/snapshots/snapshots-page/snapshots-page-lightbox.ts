import type { Html } from '@effect/ui/html';
import type { LicenceMode } from '@studio/image-search/shared/model/licence.ts';
import type { SnapshotId } from '@studio/image-search/shared/model/snapshot-id.ts';
import { Function, Option, Struct } from 'effect';

import type { SnapshotAssessmentStatus, SnapshotFavorite } from '#src/features/snapshots/model/snapshot-choices.ts';
import type { LightboxPlace } from '#src/features/snapshots/model/snapshot-lightbox-place.ts';
import { SnapshotLightbox } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.ts';
import { SnapshotsPageMessage } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';

/**
 * Props of {@link SnapshotsPageLightbox}: where the lightbox is, how the last save of its rating and notes stands, the
 * favorite saved under it, the path of the page, which keys the lightbox, and the licence mode the gallery searches
 * under, which a download's rights are checked against.
 */
export interface SnapshotsPageLightboxProps extends LightboxPlace {
  readonly assessment: SnapshotAssessmentStatus;
  readonly favorite: Option.Option<SnapshotFavorite>;
  readonly licenceMode: LicenceMode;
  readonly path: string;
}

/**
 * Options of {@link SnapshotsPageLightbox}: where the lightbox is, as its `props`.
 */
export interface SnapshotsPageLightboxOptions {
  readonly props: SnapshotsPageLightboxProps;
}

/**
 * The message a request of the lightbox about the snapshot it shows sends, none while it shows none.
 */
const aboutShown = (place: SnapshotsPageLightboxOptions['props'], message: (id: SnapshotId) => typeof SnapshotsPageMessage.Type) => {
  return () => {
    return Option.getOrUndefined(Option.map(place.id, message));
  };
};

/**
 * What the lightbox asks about the snapshot it shows, each answered with the page's message that names that snapshot,
 * none while it shows none.
 */
const requestsAbout = (place: SnapshotsPageLightboxOptions['props']) => {
  return {
    RequestedCopyId: aboutShown(place, (id) => {
      return SnapshotsPageMessage.RequestedCopySnapshotId({
        id,
      });
    }),
    RequestedReject: aboutShown(place, (id) => {
      return SnapshotsPageMessage.RequestedRejectSnapshot({
        id,
      });
    }),
    RequestedToggleFavorite: aboutShown(place, (id) => {
      return SnapshotsPageMessage.RequestedToggleFavoriteSnapshot({
        id,
      });
    }),
  };
};

/**
 * What the lightbox is given of the snapshot it shows: the gallery's record of it, its neighbours, whether it is open,
 * its favorite, how the last save of its rating and notes stands and the licence mode its download is checked against.
 */
const lightboxPropsOf = (place: SnapshotsPageLightboxOptions['props']) => {
  return {
    assessment: place.assessment,
    card: place.shown,
    favorite: place.favorite,
    hasNext: Option.isSome(place.next),
    hasPrevious: Option.isSome(place.previous),
    id: place.id,
    isOpen: place.isOpen,
    licenceMode: place.licenceMode,
  };
};

/**
 * The lightbox of the snapshot the address names, mounted for as long as the page so its close can play out: open while
 * the address names a snapshot, at the snapshot it names, and with the gallery's own record of it and its neighbours,
 * when the gallery holds them, the favorite saved under it and how the last save of its rating and notes stands.
 */
export const SnapshotsPageLightbox = (h: Html.H<typeof SnapshotsPageMessage.Type>, options: SnapshotsPageLightboxOptions) => {
  const place = options.props;

  return SnapshotLightbox(h, {
    key: place.path,
    onEmit: {
      ...requestsAbout(place),
      Closed: Function.constant(SnapshotsPageMessage.ClosedSnapshot()),
      RequestedClose: Function.constant(SnapshotsPageMessage.RequestedCloseSnapshot()),
      RequestedNext: Function.constant(SnapshotsPageMessage.RequestedNextSnapshot()),
      RequestedPrevious: Function.constant(SnapshotsPageMessage.RequestedPreviousSnapshot()),
      RequestedSaveAssessment: (draft) => {
        return aboutShown(place, (id) => {
          return SnapshotsPageMessage.RequestedSaveAssessmentSnapshot({
            ...Struct.omit(draft, ['_tag']),
            id,
          });
        })();
      },
    },
    props: lightboxPropsOf(place),
  });
};
