import { UiSchema } from '@effect/ui';
import { LicenceModeSchema } from '@studio/image-search/shared/model/licence.ts';
import { SnapshotIdSchema } from '@studio/image-search/shared/model/snapshot-id.ts';
import { SnapshotSchema } from '@studio/image-search/shared/model/snapshot.ts';
import { ModalIdSchema } from '@studio/ui/shared/ui/modal/modal.ts';
import { Schema } from 'effect';

/**
 * The id of the lightbox's dialog.
 */
export const LIGHTBOX_ID = ModalIdSchema.make('snapshot-lightbox');

/**
 * Props of the lightbox: the snapshot it shows (`id`), kept while its close plays out, the gallery's own record of it
 * when the gallery holds it (`card`), whose title and thumbnail show while the detail loads, whether it is open, whether
 * the gallery has a snapshot before and after it, and the licence mode the gallery searches under, which a download is
 * checked against.
 */
export const SnapshotLightboxProps = Schema.Struct({
  card: Schema.Option(SnapshotSchema),
  hasNext: Schema.Boolean,
  hasPrevious: Schema.Boolean,
  id: Schema.Option(SnapshotIdSchema),
  isOpen: Schema.Boolean,
  licenceMode: LicenceModeSchema,
});

/**
 * What the lightbox holds of what the person did: whether its details panel, a sheet, is open.
 */
export const SnapshotLightboxModel = Schema.Struct({
  isPanelOpen: Schema.Boolean,
});

/**
 * What happens in the lightbox: a person or a key asked for the next or the previous snapshot or to close it, its
 * close played out, the details panel was opened or closed, or a key asked to download the original.
 */
export const SnapshotLightboxMessage = UiSchema.TaggedEnum({
  OpenedPanel: {},
  RequestedClosePanel: {},
  RequestedCloseSnapshot: {},
  RequestedDownload: {},
  RequestedNext: {},
  RequestedPrevious: {},
  SettledClose: {},
});

/**
 * What the lightbox tells the page that holds it: it asks to close, to show the next or the previous snapshot, and
 * tells that its close played out.
 */
export const SnapshotLightboxEvents = UiSchema.TaggedEnum({
  Closed: {},
  RequestedClose: {},
  RequestedNext: {},
  RequestedPrevious: {},
});
