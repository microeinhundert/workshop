import { Route } from '@effect/ui';
import { SnapshotIdSchema } from '@microeinhundert/studio-image-search/shared/model/snapshot-id.ts';
import { Struct } from 'effect';

import { SnapshotDownloadRequestSchema } from '#src/shared/model/snapshot-download-request.ts';

/**
 * The parameters of a snapshot's file: the snapshot it is of.
 */
const SNAPSHOT_PARAMS = {
  id: SnapshotIdSchema,
};

/**
 * What a snapshot's file is asked for besides the snapshot: the use its rights are checked against and which file of it,
 * the original unless the preview is asked for.
 */
const SNAPSHOT_SEARCH = Struct.omit(SnapshotDownloadRequestSchema.fields, ['id']);

/**
 * The files of a snapshot the Snapshot Finder's lightbox downloads: the provider's original, or the smaller preview when
 * it is asked for, streamed through the Worker as an attachment, and the attribution manifest that goes with it.
 */
export const SnapshotFileRoute = Route.union({
  Attribution: Route.make('/snapshots/:id/attribution', {
    params: SNAPSHOT_PARAMS,
    search: SNAPSHOT_SEARCH,
  }),
  Original: Route.make('/snapshots/:id/original', {
    params: SNAPSHOT_PARAMS,
    search: SNAPSHOT_SEARCH,
  }),
});
