import type { Html } from '@effect/ui/html';
import type { LicenceMode } from '@microeinhundert/studio-image-search/shared/model/licence.ts';
import type { SnapshotId } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Array, Function, Option, Struct } from 'effect';

import { type SnapshotCollectionChoice, SnapshotCollectionChoiceSchema } from '#src/features/snapshots/client/snapshot-collection-saves.ts';
import type { SnapshotAssessmentDraft, SnapshotAssessmentStatus, SnapshotFavorite } from '#src/features/snapshots/model/snapshot-choices.ts';
import type { CollectionMark } from '#src/features/snapshots/model/snapshot-collection-marks.ts';
import type { LightboxPlace } from '#src/features/snapshots/model/snapshot-lightbox-place.ts';
import { SnapshotLightbox } from '#src/features/snapshots/ui/snapshot-lightbox/snapshot-lightbox.ts';
import { SnapshotsPageMessage } from '#src/pages/snapshots/snapshots-page/snapshots-page-messages.ts';
import type { SnapshotCollectionId } from '#src/shared/model/identifiers.ts';

/**
 * Props of {@link SnapshotsPageLightbox}: where the lightbox is, how the last save of its rating and notes stands, the
 * collections marked with whether the snapshot is in them, the favorite saved under it, the path of the page, which
 * keys the lightbox, and the licence mode the gallery searches under, which a download's rights are checked against.
 */
export interface SnapshotsPageLightboxProps extends LightboxPlace {
  readonly assessment: SnapshotAssessmentStatus;
  readonly collections: readonly CollectionMark[];
  readonly favorite: Option.Option<SnapshotFavorite>;
  readonly licenceMode: LicenceMode;
  readonly path: string;
}

/**
 * Options of {@link SnapshotsPageLightbox}.
 */
export interface SnapshotsPageLightboxOptions {
  /**
   * Where the lightbox is.
   */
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
 * The change a press on a collection chooses for the snapshot shown: taking it out of a collection that holds it, else
 * putting it in with the gallery's record of it. None for a snapshot the gallery does not hold, which nothing could
 * add.
 */
const toggledCollection = (place: SnapshotsPageLightboxOptions['props'], collectionId: SnapshotCollectionId): Option.Option<SnapshotCollectionChoice> => {
  const isMember = Array.some(place.collections, (mark) => {
    return mark.id === collectionId && mark.isMember;
  });

  if (isMember) {
    return Option.map(place.id, (snapshotId) => {
      return SnapshotCollectionChoiceSchema.cases.Remove.make({
        collectionId,
        snapshotId,
      });
    });
  }

  return Option.map(place.shown, (snapshot) => {
    return SnapshotCollectionChoiceSchema.cases.Add.make({
      collectionId,
      snapshot,
    });
  });
};

/**
 * What the lightbox asks about the snapshot it shows, each answered with the page's message that names that snapshot,
 * none while it shows none: to copy its ID, to reject it and to favorite it.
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
 * What the lightbox asks about the choices a person leaves on the snapshot it shows: to save its rating and notes, and
 * to put it in a collection or take it out.
 */
const requestsToSave = (place: SnapshotsPageLightboxOptions['props']) => {
  return {
    RequestedSaveAssessment: (draft: SnapshotAssessmentDraft) => {
      return aboutShown(place, (id) => {
        return SnapshotsPageMessage.RequestedSaveAssessmentSnapshot({
          ...Struct.pick(draft, ['notes', 'rating']),
          id,
        });
      })();
    },
    RequestedToggleCollection: ({ collectionId }: { readonly collectionId: SnapshotCollectionId }) => {
      return Option.getOrUndefined(
        Option.map(toggledCollection(place, collectionId), (change) => {
          return SnapshotsPageMessage.RequestedCollectionChoice({
            change,
          });
        }),
      );
    },
  };
};

/**
 * What the lightbox is given of the snapshot it shows: the gallery's record of it, its neighbours and position, whether
 * it is open, the collections marked with whether it is in them, its favorite, how the last save of its rating and
 * notes stands and the licence mode its download is checked against.
 */
const lightboxPropsOf = (place: SnapshotsPageLightboxOptions['props']) => {
  return {
    assessment: place.assessment,
    card: place.shown,
    collections: place.collections,
    favorite: place.favorite,
    hasNext: Option.isSome(place.next) || place.loadsNext,
    hasPrevious: Option.isSome(place.previous),
    id: place.id,
    isOpen: place.isOpen,
    licenceMode: place.licenceMode,
    position: place.position,
  };
};

/**
 * What the lightbox asks of the page itself: to close, to show the next or the previous snapshot, and that its close
 * played out.
 */
const LIGHTBOX_REQUESTS = {
  Closed: Function.constant(SnapshotsPageMessage.ClosedSnapshot()),
  RequestedClose: Function.constant(SnapshotsPageMessage.RequestedCloseSnapshot()),
  RequestedNext: Function.constant(
    SnapshotsPageMessage.RequestedMoveSnapshot({
      direction: 'next',
    }),
  ),
  RequestedPrevious: Function.constant(
    SnapshotsPageMessage.RequestedMoveSnapshot({
      direction: 'previous',
    }),
  ),
};

/**
 * The lightbox of the snapshot the address names, mounted for as long as the page so its close can play out: open while
 * the address names a snapshot, at the snapshot it names, and with the gallery's own record of it and its neighbours,
 * when the gallery holds them, the collections marked with whether it is in them, the favorite saved under it and how
 * the last save of its rating and notes stands.
 */
export const SnapshotsPageLightbox = (h: Html.H<typeof SnapshotsPageMessage.Type>, options: SnapshotsPageLightboxOptions) => {
  const place = options.props;

  return SnapshotLightbox(h, {
    key: place.path,
    onEmit: Struct.assign(Struct.assign(LIGHTBOX_REQUESTS, requestsAbout(place)), requestsToSave(place)),
    props: lightboxPropsOf(place),
  });
};
