import { UiSchema } from '@effect/ui';
import { LicenceModeSchema } from '@microeinhundert/studio-image-search/shared/model/licence.ts';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { SnapshotSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot.ts';
import { ModalIdSchema } from '@microeinhundert/studio-ui/shared/ui/modal/modal.ts';
import { Schema } from 'effect';

import { SnapshotAssessmentDraftSchema, SnapshotAssessmentStatusSchema, SnapshotFavoriteSchema } from '#src/features/snapshots/model/snapshot-choices.ts';
import { CollectionMarkSchema } from '#src/features/snapshots/model/snapshot-collection-marks.ts';
import { SnapshotCollectionIdSchema } from '#src/shared/model/identifiers.ts';

/**
 * The id of the lightbox's dialog.
 */
export const LIGHTBOX_ID = ModalIdSchema.make('snapshot-lightbox');

/**
 * The key of the lightbox's details sheet. The lightbox keys its dialog ({@link LIGHTBOX_ID}) and its sheet so tests
 * can address them by name; a scene needs a key only where a parent holds two dialogs of one kind.
 */
export const LIGHTBOX_SHEET_KEY = 'snapshot-lightbox-details';

/**
 * Props of the lightbox: the snapshot it shows (`id`), kept while its close plays out, the gallery's own record of it
 * when the gallery holds it (`card`), whose title and thumbnail show while the detail loads, the favorite saved under
 * it (`favorite`), none while it is none, how the last save of its rating and notes stands (`assessment`), the
 * collections marked with whether it is in them (`collections`), whether it is open, whether the gallery has a snapshot
 * before and after it, its position among them as the counter reads it (`position`), and the licence mode the gallery
 * searches under, which a download is checked against.
 */
export const SnapshotLightboxProps = Schema.Struct({
  assessment: SnapshotAssessmentStatusSchema,
  card: Schema.Option(SnapshotSchema),
  collections: Schema.Array(CollectionMarkSchema),
  favorite: Schema.Option(SnapshotFavoriteSchema),
  hasNext: Schema.Boolean,
  hasPrevious: Schema.Boolean,
  id: Schema.Option(SnapshotIdSchema),
  isOpen: Schema.Boolean,
  licenceMode: LicenceModeSchema,
  position: Schema.Option(Schema.String),
});

/**
 * What the lightbox holds of what the person did: whether its details panel, a sheet, is open.
 */
export const SnapshotLightboxModel = Schema.Struct({
  isPanelOpen: Schema.Boolean,
});

/**
 * What happens in the lightbox: a person or a key asked for the next or the previous snapshot, to close it, to copy its
 * ID or to download the original, its close played out, or the details panel was opened or closed.
 */
export const SnapshotLightboxMessage = UiSchema.TaggedEnum({
  RequestedClosePanel: {},
  RequestedCloseSnapshot: {},
  RequestedCopyId: {},
  RequestedDownload: {},
  RequestedNext: {},
  RequestedOpenPanel: {},
  RequestedPrevious: {},
  RequestedReject: {},
  RequestedSaveAssessment: SnapshotAssessmentDraftSchema.fields,
  RequestedToggleCollection: {
    collectionId: SnapshotCollectionIdSchema,
  },
  RequestedToggleFavorite: {},
  SettledClose: {},
});

/**
 * What the lightbox tells the page that holds it: it asks to close, to copy the snapshot's ID, to show the next or the
 * previous snapshot, to favorite or reject the snapshot shown, and tells that its close played out.
 */
export const SnapshotLightboxEvents = UiSchema.TaggedEnum({
  Closed: {},
  RequestedClose: {},
  RequestedCopyId: {},
  RequestedNext: {},
  RequestedPrevious: {},
  RequestedReject: {},
  RequestedSaveAssessment: SnapshotAssessmentDraftSchema.fields,
  RequestedToggleCollection: {
    collectionId: SnapshotCollectionIdSchema,
  },
  RequestedToggleFavorite: {},
});
